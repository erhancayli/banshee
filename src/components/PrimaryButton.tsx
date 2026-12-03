import type { ButtonHTMLAttributes } from 'react'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

export function PrimaryButton({ className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`btn btn-primary ${className}`.trim()} {...rest} />
}

export function SecondaryButton({ className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`btn ${className}`.trim()} {...rest} />
}
