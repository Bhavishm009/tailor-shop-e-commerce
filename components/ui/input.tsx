import * as React from 'react'

import { cn } from '@/lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground border-input h-10 w-full min-w-0 rounded-none border-0 border-b-[1.5px] bg-transparent px-2 py-1.5 text-base shadow-none transition-[border-color,background-color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium hover:bg-muted/25 focus-visible:border-b-primary focus-visible:bg-muted/25 focus-visible:shadow-[0_1px_0_0_var(--primary)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-b-destructive aria-invalid:shadow-[0_1px_0_0_var(--destructive)] md:text-sm',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
