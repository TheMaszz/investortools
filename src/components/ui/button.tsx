import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding whitespace-nowrap transition-[color,background-color,border-color,transform] duration-300 ease-base outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/85",
        outline:
          "border-border bg-card text-foreground hover:bg-surface aria-expanded:bg-surface",
        secondary:
          "bg-surface text-foreground hover:bg-surface-raised aria-expanded:bg-surface-raised",
        ghost:
          "text-muted-foreground hover:bg-surface hover:text-foreground aria-expanded:bg-surface aria-expanded:text-foreground",
        destructive:
          "border-border bg-card text-negative hover:bg-surface focus-visible:border-negative/50 focus-visible:ring-negative/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "button-sm gap-2 px-3 py-2",
        xs: "button-xsm gap-1 rounded-md px-2 py-1 [&_svg:not([class*='size-'])]:size-3",
        sm: "button-sm gap-2 rounded-lg px-3 py-1",
        lg: "button-md gap-2 px-4 py-3",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 rounded-lg",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
