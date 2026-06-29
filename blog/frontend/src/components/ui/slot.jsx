import { cloneElement, isValidElement } from "react"

// Fusiona className, handlers (onX) y refs entre el padre (asChild) y su hijo.
export function Slot({ children, ...props }) {
  if (!isValidElement(children)) {
    return null
  }

  const merged = { ...children.props }

  for (const key of Object.keys(props)) {
    const slotValue = props[key]
    const childValue = children.props[key]

    if (key === "className") {
      merged.className = [childValue, slotValue].filter(Boolean).join(" ")
    } else if (/^on[A-Z]/.test(key) && typeof slotValue === "function") {
      merged[key] =
        typeof childValue === "function"
          ? (...args) => {
              childValue(...args)
              slotValue(...args)
            }
          : slotValue
    } else {
      merged[key] = slotValue
    }
  }

  if (props.ref) {
    merged.ref = props.ref
  }

  return cloneElement(children, merged)
}
