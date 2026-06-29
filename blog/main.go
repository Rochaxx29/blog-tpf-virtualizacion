package main

import (
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"html/template"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	_ "github.com/go-sql-driver/mysql"
)

const sessionCookie = "tpf_session"

type Perfil struct {
	Nombre      string `json:"nombre"`
	Apellido    string `json:"apellido"`
	DNI         string `json:"dni"`
	Email       string `json:"email"`
	Carrera     string `json:"carrera"`
	Universidad string `json:"universidad"`
	FotoURL     string `json:"fotoUrl"`
}

type Entrada struct {
	ID        int       `json:"id"`
	Titulo    string    `json:"titulo"`
	Contenido string    `json:"contenido"`
	Fecha     time.Time `json:"fecha"`
}

type PageData struct {
	Perfil   Perfil    `json:"perfil"`
	Entradas []Entrada `json:"entradas"`
	Flash    string    `json:"flash"`
}

var (
	db            *sql.DB
	tmpl          *template.Template
	adminUser     string
	adminPassword string
	basePrefix    string
	sessions      = struct {
		sync.RWMutex
		m map[string]bool
	}{m: make(map[string]bool)}
)

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("Error serializando JSON: %v", err)
	}
}

func newToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func isAuthed(r *http.Request) bool {
	c, err := r.Cookie(sessionCookie)
	if err != nil {
		return false
	}
	sessions.RLock()
	defer sessions.RUnlock()
	return sessions.m[c.Value]
}

// requireAuth deja pasar el handler solo si la peticion trae una sesion valida.
func requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !isAuthed(r) {
			http.Error(w, "No autorizado", http.StatusUnauthorized)
			return
		}
		next(w, r)
	}
}

func loadPageData(r *http.Request) (PageData, error) {
	var p Perfil
	err := db.QueryRow(
		`SELECT nombre, apellido, dni, email, carrera, universidad, foto_url
		 FROM datos_personales
		 WHERE id = 1
		 LIMIT 1`,
	).Scan(
		&p.Nombre, &p.Apellido, &p.DNI, &p.Email,
		&p.Carrera, &p.Universidad, &p.FotoURL,
	)
	if err != nil {
		return PageData{}, err
	}

	rows, err := db.Query(
		`SELECT id, titulo, contenido, fecha_creacion
		 FROM entradas
		 ORDER BY fecha_creacion DESC`,
	)
	if err != nil {
		return PageData{}, err
	}
	defer rows.Close()

	var entradas []Entrada
	for rows.Next() {
		var e Entrada
		if err := rows.Scan(&e.ID, &e.Titulo, &e.Contenido, &e.Fecha); err != nil {
			return PageData{}, err
		}
		entradas = append(entradas, e)
	}
	if err := rows.Err(); err != nil {
		return PageData{}, err
	}

	return PageData{
		Perfil:   p,
		Entradas: entradas,
		Flash:    r.URL.Query().Get("msg"),
	}, nil
}

func handleIndex(w http.ResponseWriter, r *http.Request) {
	data, err := loadPageData(r)
	if err != nil {
		log.Printf("Error cargando datos de pagina: %v", err)
		http.Error(w, "Error interno del servidor", http.StatusInternalServerError)
		return
	}

	// El template necesita el prefijo de URL para construir los enlaces a los
	// assets (en la NAP el blog vive bajo /44189119/).
	page := struct {
		PageData
		BasePrefix string
	}{PageData: data, BasePrefix: basePrefix}

	if err := tmpl.ExecuteTemplate(w, "index.html", page); err != nil {
		log.Printf("Error renderizando template: %v", err)
	}
}

func handlePageData(w http.ResponseWriter, r *http.Request) {
	data, err := loadPageData(r)
	if err != nil {
		log.Printf("Error cargando datos JSON: %v", err)
		http.Error(w, "Error interno del servidor", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if err := json.NewEncoder(w).Encode(data); err != nil {
		log.Printf("Error serializando JSON: %v", err)
	}
}

func handleNuevaEntrada(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseForm(); err != nil {
		http.Redirect(w, r, "/?msg=Error+procesando+formulario", http.StatusSeeOther)
		return
	}

	titulo := r.FormValue("titulo")
	contenido := r.FormValue("contenido")
	if titulo == "" || contenido == "" {
		http.Redirect(w, r, "/?msg=Titulo+y+contenido+son+obligatorios", http.StatusSeeOther)
		return
	}

	_, err := db.Exec(
		"INSERT INTO entradas (titulo, contenido) VALUES (?, ?)",
		titulo, contenido,
	)
	if err != nil {
		log.Printf("Error insertando entrada: %v", err)
		http.Redirect(w, r, "/?msg=Error+guardando+la+entrada", http.StatusSeeOther)
		return
	}

	http.Redirect(w, r, "/?msg=Entrada+publicada+correctamente", http.StatusSeeOther)
}

func handleCambiarFoto(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(2 << 20); err != nil {
		http.Redirect(w, r, "/?msg=La+foto+no+puede+superar+2MB", http.StatusSeeOther)
		return
	}

	file, _, err := r.FormFile("foto")
	if err != nil {
		http.Redirect(w, r, "/?msg=Error+al+recibir+la+foto", http.StatusSeeOther)
		return
	}
	defer file.Close()

	dst, err := os.Create("static/foto.jpg")
	if err != nil {
		log.Printf("Error creando archivo de foto: %v", err)
		http.Redirect(w, r, "/?msg=Error+guardando+la+foto", http.StatusSeeOther)
		return
	}
	defer dst.Close()

	if _, err := io.Copy(dst, file); err != nil {
		log.Printf("Error copiando foto: %v", err)
		http.Redirect(w, r, "/?msg=Error+guardando+la+foto", http.StatusSeeOther)
		return
	}

	http.Redirect(w, r, "/?msg=Foto+actualizada+correctamente", http.StatusSeeOther)
}

func handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "Solicitud invalida", http.StatusBadRequest)
		return
	}

	// Comparacion en tiempo constante para no filtrar credenciales por timing.
	userOK := subtle.ConstantTimeCompare([]byte(body.Username), []byte(adminUser)) == 1
	passOK := subtle.ConstantTimeCompare([]byte(body.Password), []byte(adminPassword)) == 1
	if !userOK || !passOK {
		http.Error(w, "Usuario o contrasena incorrectos", http.StatusUnauthorized)
		return
	}

	token, err := newToken()
	if err != nil {
		http.Error(w, "Error interno del servidor", http.StatusInternalServerError)
		return
	}

	sessions.Lock()
	sessions.m[token] = true
	sessions.Unlock()

	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   60 * 60 * 12, // 12 horas
	})
	writeJSON(w, map[string]bool{"authed": true})
}

func handleLogout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		sessions.Lock()
		delete(sessions.m, c.Value)
		sessions.Unlock()
	}
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		MaxAge:   -1,
	})
	writeJSON(w, map[string]bool{"authed": false})
}

func handleSession(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, map[string]bool{"authed": isAuthed(r)})
}

func handleBorrarEntrada(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		http.Error(w, "ID invalido", http.StatusBadRequest)
		return
	}

	res, err := db.Exec("DELETE FROM entradas WHERE id = ?", id)
	if err != nil {
		log.Printf("Error borrando entrada %d: %v", id, err)
		http.Error(w, "Error borrando la entrada", http.StatusInternalServerError)
		return
	}

	if n, _ := res.RowsAffected(); n == 0 {
		http.Error(w, "La entrada no existe", http.StatusNotFound)
		return
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func main() {
	dsn := env("DB_DSN",
		"bloguser:TPFblog2026@tcp(192.168.100.201:3306)/blog_db?parseTime=true&charset=utf8mb4")

	adminUser = env("ADMIN_USER", "44189119")
	adminPassword = env("ADMIN_PASSWORD", "Admin587")

	// Prefijo de URL bajo el que se publica el sitio. Vacio en el lab (raiz),
	// "/44189119" en la NAP detras del proxy de la facultad.
	basePrefix = env("BASE_PREFIX", "")

	var err error
	db, err = sql.Open("mysql", dsn)
	if err != nil {
		log.Fatalf("Error configurando DB: %v", err)
	}
	defer db.Close()

	db.SetMaxOpenConns(5)
	db.SetMaxIdleConns(2)
	db.SetConnMaxLifetime(5 * time.Minute)

	if err := db.Ping(); err != nil {
		log.Fatalf("No se pudo conectar a MariaDB: %v", err)
	}
	log.Println("Conexion a MariaDB establecida")

	tmpl = template.Must(template.ParseGlob("templates/*.html"))
	log.Println("Templates cargados")

	mux := http.NewServeMux()
	mux.Handle("GET /static/",
		http.StripPrefix("/static/", http.FileServer(http.Dir("static"))))
	mux.HandleFunc("GET /{$}", handleIndex)
	mux.HandleFunc("GET /api/page-data", handlePageData)
	mux.HandleFunc("GET /api/session", handleSession)
	mux.HandleFunc("POST /login", handleLogin)
	mux.HandleFunc("POST /logout", handleLogout)
	mux.HandleFunc("POST /nueva-entrada", requireAuth(handleNuevaEntrada))
	mux.HandleFunc("POST /cambiar-foto", requireAuth(handleCambiarFoto))
	mux.HandleFunc("DELETE /api/entradas/{id}", requireAuth(handleBorrarEntrada))

	addr := env("LISTEN_ADDR", "127.0.0.1:8000")
	log.Printf("Blog escuchando en http://%s", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}
