import type { ReactNode } from 'react'
import { motion, type HTMLMotionProps } from 'framer-motion'

// Emil Kowalski-inspired motion curves: swift start, natural deceleration, zero sluggish bounce
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]
export const EASE_SNAPPY: [number, number, number, number] = [0.16, 1, 0.3, 1]

export const SPRING_TACTILE = {
    type: 'spring' as const,
    stiffness: 420,
    damping: 32,
    mass: 0.8,
}

interface FadeInProps extends HTMLMotionProps<'div'> {
    children: ReactNode
    delay?: number
    y?: number
    duration?: number
    once?: boolean
}

export function FadeIn({
    children,
    delay = 0,
    y = 14,
    duration = 0.42,
    once = true,
    className,
    ...props
}: FadeInProps) {
    return (
        <motion.div
            initial={{ opacity: 0, y }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once, amount: 0.2 }}
            transition={{ duration, delay, ease: EASE_OUT }}
            className={className}
            {...props}
        >
            {children}
        </motion.div>
    )
}

interface StaggerContainerProps extends HTMLMotionProps<'div'> {
    children: ReactNode
    staggerDelay?: number
    delayChildren?: number
    once?: boolean
}

export function StaggerContainer({
    children,
    staggerDelay = 0.06,
    delayChildren = 0.04,
    once = true,
    className,
    ...props
}: StaggerContainerProps) {
    return (
        <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once, amount: 0.15 }}
            variants={{
                hidden: {},
                visible: {
                    transition: {
                        staggerChildren: staggerDelay,
                        delayChildren,
                    },
                },
            }}
            className={className}
            {...props}
        >
            {children}
        </motion.div>
    )
}

interface StaggerItemProps extends HTMLMotionProps<'div'> {
    children: ReactNode
    y?: number
}

export function StaggerItem({ children, y = 14, className, ...props }: StaggerItemProps) {
    return (
        <motion.div
            variants={{
                hidden: { opacity: 0, y },
                visible: {
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.38, ease: EASE_OUT },
                },
            }}
            className={className}
            {...props}
        >
            {children}
        </motion.div>
    )
}

interface InteractiveSurfaceProps extends HTMLMotionProps<'div'> {
    children: ReactNode
    lift?: number
}

export function InteractiveSurface({
    children,
    lift = -3,
    className,
    ...props
}: InteractiveSurfaceProps) {
    return (
        <motion.div
            whileHover={{ y: lift, transition: { duration: 0.18, ease: EASE_OUT } }}
            whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
            className={className}
            {...props}
        >
            {children}
        </motion.div>
    )
}
