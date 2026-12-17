import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { EASE_OUT } from '../components/motion/MotionPrimitives'

type ToastVariant = 'success' | 'error' | 'info'

interface ToastItem {
    id: string
    message: string
    variant: ToastVariant
}

interface ToastContextValue {
    showToast: (message: string, variant?: ToastVariant) => void
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([])

    const dismiss = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
    }, [])

    const showToast = useCallback(
        (message: string, variant: ToastVariant = 'info') => {
            const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
            setToasts((prev) => [...prev.slice(-3), { id, message, variant }])
            window.setTimeout(() => dismiss(id), 4000)
        },
        [dismiss]
    )

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <div
                aria-live="polite"
                className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
            >
                <AnimatePresence mode="popLayout">
                    {toasts.map((toast) => {
                        const Icon =
                            toast.variant === 'success'
                                ? CheckCircle2
                                : toast.variant === 'error'
                                ? AlertCircle
                                : Info

                        const accentClass =
                            toast.variant === 'success'
                                ? 'border-emerald-500/30 text-emerald-400'
                                : toast.variant === 'error'
                                ? 'border-rose-500/30 text-rose-400'
                                : 'border-primary/30 text-primary'

                        return (
                            <motion.div
                                key={toast.id}
                                layout
                                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                transition={{ duration: 0.22, ease: EASE_OUT }}
                                className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl bg-surface-dark/95 backdrop-blur-xl border shadow-2xl shadow-black/60 ${accentClass}`}
                            >
                                <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                                <p className="text-xs font-medium text-slate-200 leading-relaxed flex-1">
                                    {toast.message}
                                </p>
                                <button
                                    onClick={() => dismiss(toast.id)}
                                    className="text-slate-500 hover:text-slate-200 transition-colors p-0.5"
                                    aria-label="Dismiss notification"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </motion.div>
                        )
                    })}
                </AnimatePresence>
            </div>
        </ToastContext.Provider>
    )
}

export function useToast() {
    const ctx = useContext(ToastContext)
    if (!ctx) throw new Error('useToast must be used within a ToastProvider')
    return ctx
}
