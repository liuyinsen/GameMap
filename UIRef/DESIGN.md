# Design System Specification: Precision Minimalism for 3D Environments

## 1. Overview & Creative North Star
The North Star for this design system is **"The Kinetic Lens."** 

In a 3D map editing tool, the data is the hero. The UI must not act as a frame that traps the content, but as a sophisticated, translucent lens that floats above it. We are moving away from the "gray box" software aesthetic of the 2010s and toward a high-end editorial experience. We achieve this through **Intentional Asymmetry**—where property inspectors and toolbars are not perfectly mirrored, creating a sense of professional purpose—and **Atmospheric Depth**, utilizing the full spectrum of charcoal and slate tokens to simulate physical layers of glass and light.

## 2. Colors & Surface Architecture
The palette is rooted in deep obsidian and slate tones to minimize eye fatigue and allow the 3D viewport colors to pop.

### The "No-Line" Rule
Standard 1px solid borders are strictly prohibited for sectioning. They create visual noise and "grid-lock" the interface. Instead, boundaries must be defined through **Background Tonal Shifts**. 
- To separate a side panel from the viewport, use `surface_container_low` (#131313) against the main `background` (#0e0e0e).
- To separate a header within that panel, use `surface_container_high` (#1f2020).

### Surface Hierarchy & Nesting
Treat the UI as a physical stack of materials. 
1.  **The Base Layer:** `background` (#0e0e0e) – The void where the 3D map lives.
2.  **The Work Surfaces:** `surface_container` (#191a1a) – Main side panels and bottom sheets.
3.  **The Interactive Elements:** `surface_container_highest` (#252626) – Input fields and nested property groups.

### The Glass & Gradient Rule
For floating toolbars and HUD elements that overlap the 3D viewport, use **Glassmorphism**. Apply `surface_container_low` at 70% opacity with a `backdrop-filter: blur(12px)`. This ensures the UI feels integrated into the 3D space rather than "pasted" on top. For primary actions, use a subtle linear gradient from `primary` (#bdc2ff) to `primary_container` (#2f3aa3) to provide a "lit" signature look.

## 3. Typography
We use **Inter** to maintain a technical, clean, and highly legible feel. The hierarchy is designed for "skimmability" in dense data environments.

- **Headline Scale:** Use `headline-sm` (#e7e5e5) for major panel titles. Use wide letter-spacing (tracking) on `label-sm` (#acabaa) for "All Caps" category headers to create an editorial, high-end look.
- **Body & Data:** `body-md` is your workhorse for descriptions. For coordinate inputs and 3D data points, use `label-md` with `on_surface_variant` (#acabaa) to ensure the data is legible but doesn't compete with primary UI labels.
- **Visual Soul:** Use a massive `display-md` scale for empty-state watermarks or background section numbers to break the "software" feel with a touch of brutalist typography.

## 4. Elevation & Depth
In this design system, depth is communicated through light and material density, not structural lines.

### The Layering Principle
Achieve lift by stacking tiers. Place a `surface_container_highest` card on top of a `surface_container_low` panel. This creates a "soft lift." 

### Ambient Shadows
For floating modals or context menus, use **Ambient Shadows**. 
- **Color:** Use a tinted shadow based on `surface_container_lowest` at 40% opacity.
- **Spec:** `0px 8px 24px rgba(0, 0, 0, 0.4)`. Avoid hard black shadows; they look "muddy" on charcoal backgrounds.

### The "Ghost Border" Fallback
If a visual separator is required for accessibility, use a **Ghost Border**. Apply the `outline_variant` (#484848) at **15% opacity**. It should be felt, not seen.

## 5. Components

### Buttons
- **Primary:** `primary_container` background with `on_primary_container` text. Use `xl` (0.75rem) rounding for a modern, approachable feel.
- **Secondary/Action:** `surface_container_highest` with a `Ghost Border`. This keeps the focus on the primary tool.

### Property Inspectors (Input Fields)
Inputs should not have borders. Use `surface_container_highest` (#252626) with a subtle `0.1rem` (0.5 spacing) bottom-heavy padding. When focused, shift the background to `surface_bright` (#2b2c2c) and add a `primary` (#bdc2ff) glow to the icon/label.

### Toolbars (Floating)
Floating toolbars should use the **Glassmorphism** rule. Use a `md` (0.375rem) corner radius. For active tools, use `secondary_container` (#2e3c50) to highlight the selection without the "loudness" of the primary accent.

### Layer Stacks & Lists
Forbid the use of divider lines between layers in a list. Use `spacing-2` (0.4rem) of vertical white space and a subtle background shift (`surface_container_low` vs `surface_container`) on hover to indicate interactivity.

### 3D Viewport Gizmos
Use `tertiary` (#dee5ff) and `error` (#ec7c8a) for axis manipulators. These high-contrast colors ensure they are visible against both the dark UI and complex 3D geometry.

## 6. Do's and Don'ts

### Do
- **Do** use `surface_container_lowest` for the deepest parts of the UI, such as the viewport or recessed wells.
- **Do** use `spacing-10` and `spacing-12` to create generous "breathing room" around major headers. 
- **Do** use the `primary_dim` token for icons to ensure they don't overpower the text labels.

### Don't
- **Don't** use 100% white (#FFFFFF) for text. Always use `on_surface` (#e7e5e5) to prevent "vibrating" text on dark backgrounds.
- **Don't** use standard `none` or `sm` rounding for panels. Use `lg` or `xl` to soften the technical nature of the 3D tool.
- **Don't** use a shadow on a component that is already defined by a background color shift. This is "double-styling" and creates visual clutter.