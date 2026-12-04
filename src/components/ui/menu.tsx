import * as React from "react";
import { DropdownMenu as Menu, Popover as Pop } from "radix-ui";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

// Dropdown menus and popovers (radix). Flat card surface, 1px strong border, the one soft shadow
// DESIGN.md allows for floating panels.

const panel =
  "z-50 min-w-[160px] rounded-md border border-border-strong bg-card p-1 text-sm text-foreground shadow-[0_12px_32px_rgba(0,0,0,.5)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0";

const DropdownMenu = Menu.Root;
const DropdownMenuTrigger = Menu.Trigger;
const DropdownMenuSub = Menu.Sub;

function DropdownMenuContent({ className, sideOffset = 4, align = "start", ...props }: React.ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content sideOffset={sideOffset} align={align} className={cn(panel, className)} {...props} />
    </Menu.Portal>
  );
}

const itemClass =
  "relative flex h-7 cursor-default items-center gap-2 rounded-xs px-2 outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted [&_svg]:size-3.5 [&_svg]:shrink-0";

function DropdownMenuItem({ className, ...props }: React.ComponentProps<typeof Menu.Item>) {
  return <Menu.Item className={cn(itemClass, className)} {...props} />;
}

/** A menu row with a tick when `checked`. The menu stays open so several can be picked. */
function DropdownMenuCheckboxItem({ className, children, ...props }: React.ComponentProps<typeof Menu.CheckboxItem>) {
  return (
    <Menu.CheckboxItem className={cn(itemClass, "pr-7", className)} onSelect={(e) => e.preventDefault()} {...props}>
      {children}
      <Menu.ItemIndicator className="absolute right-2">
        <Check strokeWidth={1.75} />
      </Menu.ItemIndicator>
    </Menu.CheckboxItem>
  );
}

const DropdownMenuRadioGroup = Menu.RadioGroup;

function DropdownMenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof Menu.RadioItem>) {
  return (
    <Menu.RadioItem className={cn(itemClass, "pr-7", className)} {...props}>
      {children}
      <Menu.ItemIndicator className="absolute right-2">
        <Check strokeWidth={1.75} />
      </Menu.ItemIndicator>
    </Menu.RadioItem>
  );
}

function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof Menu.Separator>) {
  return <Menu.Separator className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />;
}

function DropdownMenuLabel({ className, ...props }: React.ComponentProps<typeof Menu.Label>) {
  return <Menu.Label className={cn("px-2 py-1 text-2xs text-subtle", className)} {...props} />;
}

function DropdownMenuSubTrigger({ className, children, ...props }: React.ComponentProps<typeof Menu.SubTrigger>) {
  return (
    <Menu.SubTrigger className={cn(itemClass, "data-[state=open]:bg-muted", className)} {...props}>
      {children}
      <ChevronRight className="ml-auto text-subtle" strokeWidth={1.75} />
    </Menu.SubTrigger>
  );
}

function DropdownMenuSubContent({ className, ...props }: React.ComponentProps<typeof Menu.SubContent>) {
  return (
    <Menu.Portal>
      <Menu.SubContent sideOffset={6} className={cn(panel, className)} {...props} />
    </Menu.Portal>
  );
}

const Popover = Pop.Root;
const PopoverTrigger = Pop.Trigger;
const PopoverAnchor = Pop.Anchor;

function PopoverContent({ className, sideOffset = 4, align = "start", ...props }: React.ComponentProps<typeof Pop.Content>) {
  return (
    <Pop.Portal>
      <Pop.Content sideOffset={sideOffset} align={align} className={cn(panel, "p-3", className)} {...props} />
    </Pop.Portal>
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  Popover,
  PopoverTrigger,
  PopoverAnchor,
  PopoverContent,
};
