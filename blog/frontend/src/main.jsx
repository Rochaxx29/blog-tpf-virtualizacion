import React, { useCallback, useEffect, useMemo, useState } from "react"
import { createRoot } from "react-dom/client"
import {
  Camera,
  Download,
  FileText,
  Mail,
  RefreshCw,
  Send,
  PenLine,
  LogIn,
  LogOut,
  Lock,
  Trash2,
} from "lucide-react"
import "./index.css"
import { Badge } from "./components/ui/badge"
import { Button } from "./components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./components/ui/card"
import { Input } from "./components/ui/input"
import { Textarea } from "./components/ui/textarea"

const MAX_FOTO_BYTES = 2 * 1024 * 1024

// Prefijo de URL inyectado por el server Go (vacio en el lab, "/44189119" en la
// NAP). Se antepone a todas las llamadas a la API, formularios y enlaces para
// que funcionen detras del proxy de la facultad.
const BASE = (typeof window !== "undefined" && window.__BASE_PREFIX__) || ""

function formatStamp(value) {
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, "0")
  return {
    year: d.getFullYear(),
    day: `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  }
}

function FieldRow({ label, children }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="field-label w-24 shrink-0">{label}</span>
      <span className="min-w-0 break-words font-mono text-sm text-foreground">{children}</span>
    </div>
  )
}

function App() {
  const [data, setData] = useState(null)
  const [error, setError] = useState("")
  const [photoError, setPhotoError] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [loginError, setLoginError] = useState("")

  const loadData = useCallback(() => {
    return fetch(`${BASE}/api/page-data${window.location.search}`)
      .then((response) => {
        if (!response.ok) throw new Error("No se pudieron cargar los datos del blog")
        return response.json()
      })
      .then(setData)
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    loadData()
    fetch(`${BASE}/api/session`)
      .then((r) => r.json())
      .then((s) => setAuthed(Boolean(s.authed)))
      .catch(() => {})
  }, [loadData])

  async function handleLogin(event) {
    event.preventDefault()
    setLoginError("")
    try {
      const res = await fetch(`${BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      })
      if (!res.ok) {
        setLoginError("Usuario o contraseña incorrectos")
        return
      }
      setAuthed(true)
      setUsername("")
      setPassword("")
    } catch {
      setLoginError("No se pudo iniciar sesión")
    }
  }

  async function handleLogout() {
    try {
      await fetch(`${BASE}/logout`, { method: "POST" })
    } catch {
      /* aunque falle la red, limpiamos el estado local */
    }
    setAuthed(false)
  }

  async function handleDelete(id) {
    if (!window.confirm("¿Borrar esta entrada? No se puede deshacer.")) return
    try {
      const res = await fetch(`${BASE}/api/entradas/${id}`, { method: "DELETE" })
      if (!res.ok) {
        window.alert("No se pudo borrar la entrada.")
        return
      }
      loadData()
    } catch {
      window.alert("No se pudo borrar la entrada.")
    }
  }

  const initials = useMemo(() => {
    const perfil = data?.perfil
    if (!perfil) return "TP"
    return `${perfil.nombre?.[0] ?? ""}${perfil.apellido?.[0] ?? ""}`.toUpperCase() || "TP"
  }, [data])

  function handleFotoChange(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    if (file.size > MAX_FOTO_BYTES) {
      window.alert("La foto supera los 2 MB. Elegí una imagen más liviana.")
      input.value = ""
      return
    }
    input.form?.submit()
  }

  if (error) {
    return (
      <main className="container flex min-h-screen items-center justify-center">
        <Card className="margin-rule max-w-lg">
          <CardHeader>
            <p className="field-label mb-2">error de carga</p>
            <CardTitle>No se pudo cargar la bitácora</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
        </Card>
      </main>
    )
  }

  if (!data) {
    return (
      <main className="container flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3 font-mono text-sm text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Cargando bitácora…
        </div>
      </main>
    )
  }

  const { perfil, entradas, flash } = data
  const showPhoto = perfil.fotoUrl && !photoError

  return (
    <main className="min-h-screen pb-16">
      {/* Hero: etiqueta de tapa del cuaderno */}
      <section className="border-b bg-card">
        <div className="container grid gap-10 py-12 lg:grid-cols-[1fr_360px] lg:items-end">
          <div className="margin-rule flex flex-col gap-6">
            <div className="flex items-center gap-3">
              <span className="field-label">Bitácora · TPF Virtualización</span>
              <span className="log-divider hidden flex-1 sm:block" />
              <Badge>{entradas.length} entradas</Badge>
            </div>

            <div className="space-y-4">
              <h1 className="text-5xl leading-[0.95] sm:text-6xl">
                {perfil.nombre}
                <br />
                {perfil.apellido}
              </h1>
              <p className="max-w-xl text-base leading-7 text-muted-foreground">
                Datos personales, entradas publicables y el informe del desarrollo, corriendo en
                un contenedor LXC liviano sobre Proxmox.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {authed ? (
                <Button asChild>
                  <a href="#nueva-entrada">
                    <PenLine className="h-4 w-4" />
                    Publicar entrada
                  </a>
                </Button>
              ) : null}
              <Button variant="outline" asChild>
                <a href={`${BASE}/static/informe.pdf`} target="_blank" rel="noreferrer">
                  <Download className="h-4 w-4" />
                  Informe PDF
                </a>
              </Button>
            </div>
          </div>

          {/* Ficha personal: tarjeta indexada */}
          <Card className="overflow-hidden">
            <CardContent className="space-y-5 p-6">
              <div className="flex items-center gap-4">
                <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-sm border bg-secondary font-display text-2xl text-muted-foreground">
                  {showPhoto ? (
                    <img
                      src={`${BASE}${perfil.fotoUrl}`}
                      alt={`Foto de ${perfil.nombre} ${perfil.apellido}`}
                      className="h-full w-full object-cover"
                      onError={() => setPhotoError(true)}
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-lg leading-tight">
                    {perfil.nombre} {perfil.apellido}
                  </p>
                  <p className="field-label mt-1">Ficha personal</p>
                </div>
              </div>

              <div className="space-y-2 border-t border-dashed pt-4">
                <FieldRow label="DNI">{perfil.dni}</FieldRow>
                <FieldRow label="Carrera">{perfil.carrera}</FieldRow>
                <FieldRow label="Universidad">{perfil.universidad}</FieldRow>
                <FieldRow label="Email">{perfil.email}</FieldRow>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-dashed pt-4">
                <Button variant="secondary" size="sm" asChild>
                  <a href={`mailto:${perfil.email}`}>
                    <Mail className="h-4 w-4" />
                    Email
                  </a>
                </Button>
                {authed ? (
                  <form method="POST" action={`${BASE}/cambiar-foto`} encType="multipart/form-data">
                    <label className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-sm bg-secondary px-3 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/70">
                      <Camera className="h-4 w-4" />
                      Cambiar foto
                      <input
                        type="file"
                        name="foto"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleFotoChange}
                      />
                    </label>
                  </form>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="container grid gap-8 py-10 lg:grid-cols-[340px_1fr]">
        <aside className="space-y-6">
          {flash ? (
            <div className="margin-rule">
              <p className="inline bg-highlighter/60 px-1.5 py-0.5 text-sm font-medium leading-7 text-foreground decoration-clone">
                {flash}
              </p>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <p className="field-label mb-1">Administración</p>
              <CardTitle className="flex items-center gap-2">
                <Lock className="h-5 w-5" />
                {authed ? "Sesión iniciada" : "Acceso del autor"}
              </CardTitle>
              <CardDescription>
                {authed
                  ? "Podés publicar, borrar entradas y cambiar la foto."
                  : "Iniciá sesión para administrar la bitácora."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {authed ? (
                <Button variant="outline" className="w-full" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  Cerrar sesión
                </Button>
              ) : (
                <form onSubmit={handleLogin} className="space-y-3">
                  <div className="space-y-2">
                    <label htmlFor="username" className="field-label">Usuario</label>
                    <Input
                      id="username"
                      name="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="password" className="field-label">Contraseña</label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </div>
                  {loginError ? (
                    <p className="text-sm text-red-600">{loginError}</p>
                  ) : null}
                  <Button type="submit" className="w-full">
                    <LogIn className="h-4 w-4" />
                    Iniciar sesión
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {authed ? (
            <Card id="nueva-entrada">
              <CardHeader>
                <p className="field-label mb-1">Escribir</p>
                <CardTitle>Nueva entrada</CardTitle>
                <CardDescription>Se agrega al inicio de la bitácora.</CardDescription>
              </CardHeader>
              <CardContent>
                <form method="POST" action={`${BASE}/nueva-entrada`} className="space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="titulo" className="field-label">Título</label>
                    <Input id="titulo" name="titulo" maxLength={255} required autoComplete="off" />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="contenido" className="field-label">Contenido</label>
                    <Textarea id="contenido" name="contenido" required />
                  </div>
                  <Button type="submit" className="w-full">
                    <Send className="h-4 w-4" />
                    Publicar entrada
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <p className="field-label mb-1">Adjunto</p>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Informe del desarrollo
              </CardTitle>
              <CardDescription>El PDF del TPF, listo para abrir o descargar.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full" asChild>
                <a href={`${BASE}/static/informe.pdf`} target="_blank" rel="noreferrer">
                  <Download className="h-4 w-4" />
                  Abrir informe
                </a>
              </Button>
            </CardContent>
          </Card>
        </aside>

        <div className="space-y-6">
          <div className="flex items-end justify-between gap-4 border-b border-dashed pb-3">
            <div>
              <p className="field-label mb-1">Registros</p>
              <h2 className="text-3xl">Entradas</h2>
            </div>
            <span className="font-mono text-sm text-muted-foreground">
              {entradas.length === 1 ? "1 entrada" : `${entradas.length} entradas`}
            </span>
          </div>

          {entradas.length ? (
            <ol className="space-y-0">
              {entradas.map((entrada, index) => {
                const stamp = formatStamp(entrada.fecha)
                return (
                  <li key={entrada.id}>
                    {index > 0 ? <div className="log-divider my-6" /> : null}
                    <article className="margin-rule grid gap-4 sm:grid-cols-[5rem_1fr]">
                      <div className="font-mono text-sm leading-tight text-muted-foreground">
                        <div className="text-foreground">{stamp.year}</div>
                        <div>{stamp.day}</div>
                        <div className="text-xs">{stamp.time}</div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-2xl leading-tight">{entrada.titulo}</h3>
                          {authed ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="shrink-0 text-muted-foreground hover:text-red-600"
                              onClick={() => handleDelete(entrada.id)}
                              aria-label="Borrar entrada"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          ) : null}
                        </div>
                        <p className="whitespace-pre-wrap leading-7 text-muted-foreground">
                          {entrada.contenido}
                        </p>
                      </div>
                    </article>
                  </li>
                )
              })}
            </ol>
          ) : (
            <div className="margin-rule py-8">
              <p className="font-display text-xl">La bitácora está vacía.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Publicá la primera entrada desde el formulario.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

createRoot(document.getElementById("root")).render(<App />)
