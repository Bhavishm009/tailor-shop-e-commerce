import * as React from 'react'

import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'

type TextareaProps = React.ComponentProps<'textarea'> & {
  label?: string
  hideLabel?: boolean
}

function normalizeLabelText(value: string) {
  const text = value.trim()
  if (!text) return ''
  return text.replace(/\s*\(.*?\)\s*$/, '').trim()
}

function Textarea({ className, id, label, hideLabel = false, placeholder, ...props }: TextareaProps) {
  const autoLabel = !hideLabel ? normalizeLabelText(label || (typeof placeholder === 'string' ? placeholder : '')) : ''
  const generatedId = React.useId()
  const resolvedId = id || (autoLabel ? `textarea-${generatedId}` : undefined)

  return (
    <div className="relative">
   
      <textarea
        id={resolvedId}
        data-slot="textarea"
        aria-label={props['aria-label'] || autoLabel || undefined}
        placeholder={placeholder}
        className={cn(
          'border-input placeholder:text-muted-foreground flex field-sizing-content min-h-16 w-full rounded-none border-0 border-b-[1.5px] bg-transparent px-2 py-2 text-base shadow-none transition-[border-color,background-color,box-shadow] outline-none hover:bg-muted/25 focus-visible:border-b-primary focus-visible:bg-muted/25 focus-visible:shadow-[0_1px_0_0_var(--primary)] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-b-destructive aria-invalid:shadow-[0_1px_0_0_var(--destructive)] md:text-sm',
          className,
        )}
        {...props}
      />
    </div>
  )
}

export { Textarea }
