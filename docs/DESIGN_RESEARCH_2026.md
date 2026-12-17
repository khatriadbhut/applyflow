# Applyflow: interaction and visual design research

Research date: 23 October 2026. Scope: a focused survey of 20 primary GitHub repositories, their documentation, original author commentary on generic AI design, and a companion audit of the user's local Design Lab. This is not an exhaustive search of GitHub. Repository popularity is not evidence that a particular interaction will work for this product.

The product brief is an application tool that accepts links, job text, background documents and CSV batches through one common surface. Users can find, add and move source connectors. Both initial setup and routine use should take one or two meaningful steps. The interface should feel like software the user manipulates, rather than a promotional website.

## What we got wrong

The previous screen technically reduced the number of controls, but retained the structure of a website: brand/navigation strip, large two-line promise, form in one column and an illustration in another. The lavender surface, decorative serif phrase, rounded components and tilted résumé card formed a familiar generated landing-page composition.

The specific failures were:

1. **The graphic did not do the work.** Tilting the résumé illustration did not insert data, connect a channel, reveal provenance or prepare an application. It was decoration occupying the strongest visual position.
2. **The copy sold an experience instead of naming the action.** “Drop the link. Make it yours.” and “All you. All together.” could fit unrelated products. The interface needed to say what it accepts and what is ready.
3. **Simplification removed visible capability without unifying the task.** A URL field still required separate destinations for background, job text, CSV import and connections. A small screen is not automatically a simple workflow.
4. **Connections remained settings.** Taking the user away to a general integrations page weakened the connection between adding a source and seeing its output.
5. **Depth was disconnected from interaction.** The showpiece moved, while the objects the user actually needed to add or organise did not.
6. **A numbered sequence still looked like onboarding furniture.** The user should experience the short sequence through useful actions, rather than read another step banner above a hero.

These are our judgments against this user's brief, not proof that any individual font, colour, shadow or layout is inherently bad.

## What “AI slop” means in this research

Here the useful criticism is **polished output assembled from interchangeable defaults without decisions grounded in the task**. It is not a reliable label for everything made with AI. A plain, accessible button can be the right choice. A highly original-looking interface can still be confusing.

The primary sources support several narrower observations:

- [Adrian Krebs, *Scoring Show HN submissions for AI design patterns*](https://www.adriankrebs.ch/blog/design-slop/) documents his own audit of 1,590 submissions. His checklist includes decorative serif accents, purple/glows, icon-topped cards, hero badges and numbered step sequences. His DOM/CSS heuristic reports pattern prevalence, **not the verified percentage of AI-authored sites**. He acknowledges false positives. The relevant lesson is to inspect a combination of defaults, not ban individual ingredients.
- [Anthropic, *Improving frontend design through Skills*](https://claude.com/resources/articles/improving-frontend-design-through-skills) describes a tendency toward familiar typography, purple gradients and predictable compositions when design direction is missing. This is the vendor's explanation and practice report, not a controlled causal study of every model or design system. It recommends supplying context and an explicit visual direction. Merely replacing a default font with another popular display font leaves the product problem untouched.
- [Prithvi Rajasekaran, *Harness design for long-running application development*](https://www.anthropic.com/research/harness-design-long-running-apps) separates coherent design, originality, craft and functionality. It notes that self-evaluation tends to praise mediocre output, and that even a demand for “museum quality” can cause a new visual convergence. Our implication: inspect the live interface against the user's actual tasks, rather than use enthusiastic adjectives as a quality gate.
- [Shimin Zhang, *Inhabited Design, a Skill for the AI Slop Site Problem*](https://shimin.io/journal/inhabited-design/) describes an author's experiments with specific references, customer context and visual critique. Its examples are useful qualitative process evidence. Its broader hypotheses about model attractors do not establish the cause of a particular Applyflow design failure.
- [925 Studios, *AI Slop Fonts and Gradients*](https://www.925studios.co/blog/ai-slop-design-tells) offers a design agency's critique of anonymous typography, generic claims and repeated component arrangements. It has a commercial interest and presents opinion. The useful question is whether an element expresses something specific about the product. We do not adopt its sweeping claims about model capability or treat its proposed training-data mechanism as independently established fact.

The frequently repeated Adam Wathan indigo joke was located at [the original X post](https://x.com/adamwathan/status/1953510802159219096), but X denied retrieval during this research. We do not use a second-hand quotation as technical evidence.

**Working test:** remove the logo and product name. If the main composition and copy could become a finance, writing or analytics startup with no structural changes, revisit the decisions. Then test actual input, review, correction and connection tasks. Visual distinctiveness does not replace those tests.

## Twenty primary repository references

“Risk” below means our assessment for Applyflow unless the row explicitly attributes a limitation to the project's documentation. These are references, not a statement that all their code or packages were incorporated.

| Primary source | What it does well / pattern to study | Applyflow lesson and risk |
| --- | --- | --- |
| [xyflow / React Flow](https://github.com/xyflow/xyflow) | Custom nodes, edges, positioning and controllable graph state; substantial interaction examples. | Source objects and real relationship lines can explain ingestion. Avoid exposing a full workflow editor with mandatory wiring, zoom tools and a minimap for a two-step task. |
| [Drawflow](https://github.com/jerosoler/Drawflow) | Small dependency-free flow editor, movable nodes, rerouting, module state and import/export. | A source tile should feel like a persistent object with explicit input/output meaning. Raw editor conventions and keyboard/accessibility behaviour would require additional product work. |
| [Rete.js](https://github.com/retejs/rete) | Visual workflow interfaces with dataflow/control-flow processing and multiple renderers. | Keep the source model distinct from its presentation. A complete execution-graph framework would be unnecessary complexity for a few source objects feeding one intake. |
| [tldraw](https://github.com/tldraw/tldraw) | Extensible shapes, bindings and tools; a coherent direct-manipulation canvas. | Study selection, focus, object continuity and local interaction feedback. Do not make the user navigate an unbounded empty canvas. The current SDK README also distinguishes free development use from production licensing. |
| [Excalidraw](https://github.com/excalidraw/excalidraw) | Object selection, bound arrows, undo/redo, local-first interaction and a recognisable visual identity. | Useful connectors should track the objects they relate to. Copying the sketch aesthetic would be a costume; our objects should have a consistent material of their own. |
| [cmdk](https://github.com/dip/cmdk) | An unstyled, composable command menu/combobox with item filtering and ranking. | Search connectors by service name, category and supported payload. Keep the Add action available by click and keyboard. Command shortcuts should supplement a visible entry point. |
| [dnd-kit](https://github.com/clauderic/dnd-kit) | Pointer/touch/keyboard drag patterns, collision handling, overlays and custom behaviour. | Good conceptual reference for moving connector objects. Its established non-HTML5 approach does not itself handle a file dragged from the desktop; see the maintainer's [explanation](https://github.com/clauderic/dnd-kit/discussions/306). Internal dragging and external file intake need separate handling. |
| [Adobe React Spectrum / React Aria](https://github.com/adobe/react-spectrum) | Unstyled accessible primitives across input methods, focus and state behaviour. | Its [DropZone example](https://react-aria.adobe.com/DropZone) accepts text/file content and pairs with a file picker. This closely matches a universal input surface without imposing a component-library appearance. Styling remains our responsibility. |
| [use-gesture](https://github.com/pmndrs/use-gesture) | Rich pointer/touch gestures, drag state and examples combining gestures with springs. | A lifted source can follow the pointer and settle into a bounded position. Gesture capture must not interfere with text editing, scrolling or file drops. |
| [react-spring](https://github.com/pmndrs/react-spring) | Interruptible spring-based motion across DOM and other render targets. | Use one consistent feel for lift, snap and expansion. Repeated bounce and an extra animation dependency are not requirements; ordinary CSS is enough for many states. |
| [Motion](https://github.com/motiondivision/motion) | Layout transitions, gestures, springs and orchestration in a common API. | Maintain continuity when input becomes a review object. Choose one motion approach rather than stacking engines. Motion cannot compensate for irrelevant objects or vague information hierarchy. |
| [React Bits](https://github.com/DavidHDev/react-bits) | Broad interactive component and shader catalogue with live controls and variants. | Study precise hover/press feedback, then select only what helps the task. A collection of impressive effects is not a coherent product. The repository's current licence is described as MIT plus Commons Clause; do not casually describe it as plain MIT. |
| [drei](https://github.com/pmndrs/drei) | Useful React Three Fiber abstractions for geometry, lighting, controls, materials and HTML integration. | Reference shallow materials and consistent spatial lighting. A full WebGL scene adds rendering and input complexity; keep functional text and controls in semantic HTML. |
| [pmndrs uikit](https://github.com/pmndrs/uikit) | Actual Three.js spatial UI with layout, interaction and material controls. | Demonstrates that depth can belong to real controls rather than an adjacent illustration. Its XR/game orientation and pre-styled kits are not automatically suitable for a desktop application form tool. |
| [Theatre.js](https://github.com/theatre-js/theatre) | High-fidelity authored motion for DOM, SVG, 3D and generative art. | Study choreography of a meaningful state transition. A timeline authoring system would be excessive for ordinary input states. Its README currently says development temporarily moved to a private repository, so the public tree is not proof of the latest work. |
| [Zdog](https://github.com/metafizzy/zdog) | Simple pseudo-3D using 2D Canvas/SVG primitives. The author's explanation makes the technique clear. | A connector's thickness, port and contact shadow can look physical without a large 3D environment. The illustration API does not provide a complete semantic control/input system. |
| [Rough.js](https://github.com/rough-stuff/rough) | Deterministic-looking sketch primitives in SVG/Canvas, including lines and paths. | A deliberate graphic vocabulary can be built from simple geometry. Hand-drawn strokes would conflict with an otherwise precise instrument surface, and should not be added as a generic “human” texture. |
| [Two.js](https://github.com/jonobr1/two.js) | Renderer-agnostic 2D scene geometry across SVG, Canvas and WebGL. | Study geometry and how related objects can move together. The README notes the main namespace import lacks full tree shaking; a few SVG cables do not justify importing a scene library. |
| [Paper.js](https://github.com/paperjs/paper.js) | A mature vector-graphics scripting model with paths and geometric manipulation. | Useful inspiration for editable curves and object geometry. Native SVG paths suffice for this small graph; a canvas system would also need accessible HTML equivalents. |
| [Pts](https://github.com/williamngan/pts) | Creative coding and geometric visualisation with interactive examples. | Let geometry explain source-to-output relationships and respond to manipulation. Autonomous particles or generative background motion would draw attention away from the task. |

### Implementation facts worth retaining

- React Flow's [current drag-and-drop example](https://reactflow.dev/examples/interaction/drag-and-drop) states that dragging from outside its pane is not built in, and provides a Pointer Events alternative because HTML drag-and-drop is unreliable on touch devices. Installing a graph package does not solve every drag path.
- React Flow's [accessibility guide](https://reactflow.dev/learn/advanced-use/accessibility) provides focusable nodes/edges, selection and arrow-key movement. It warns against making a custom node wrapper a button when the node contains interactive controls. A draggable source with a settings button needs separate semantics.
- The [dnd-kit file-drop issue](https://github.com/clauderic/dnd-kit/issues/1581) is consistent with the documented desktop-drag tradeoff. It is a reported limitation, not evidence that all dragging is broken.
- React Aria's [DropZone documentation](https://react-aria.adobe.com/DropZone) demonstrates inspecting accepted data types before reading dropped content, and adding a FileTrigger alternative. Apply the same boundary to CSV, documents, URLs and plain text.

## The user's local Design Lab

The companion audit indexed the catalogue's 343 element studies, 33 3D studies, 243 fonts, 132 sites, 54 palettes, 67 motion studies, 39 layouts and 14 type systems. It then read targeted metadata/implementations and inspected site captures. Those counts describe an index, not a claim that every implementation and screenshot was individually analysed.

All local paths below are relative to `the author's private design library (`design-library/`)`. The library remains a reference; private exact-copy study files and artwork are not being imported into this project.

| Local source | Specific lesson |
| --- | --- |
| `lab/CONTRACT.md` | Follow the study/reference boundaries and inspect the material's intended use. |
| `research/07-fonts.md`, §3.1 | The grotesk/serif-accent/mono-eyebrow combination is already identified as a repeated 2024–26 template. Replacing one headline font does not fix the composition. |
| `lab/systems/system-8-product-quiet/meta.js` | The safe product-font fallback can be anonymous. Character should emerge from the working tool and its interactions. |
| `research/11e-layout-ia-a11y.md`, Gestalt and WCAG sections | Group by proximity before adding containers. Provide a non-drag equivalent, visible focus and usable targets. |
| `research/11b-platform-canon.md`, materials | Glass should communicate a functional control layer, rather than cover all content. |
| `lab/elements/origin-aware-popover/` | Connector search expands from its source socket; setup appears from the selected connector. Preserve the spatial relationship and restore focus on close. |
| `lab/elements/ios-app-folder-open/` | Compact source collection opens into a searchable tray while retaining identity. Limit disclosure to one level. |
| `lab/elements/dock-magnification-spring/` | A shallow tool rail can keep the worktop clear. Use modest feedback and fixed labels; avoid exaggerated magnification. |
| `lab/elements/family-dialog-morph/` | Input can expand into review in the same place. Do not conceal a long wizard inside a small morphing surface. |
| `lab/elements/dynamic-island-morph/` and `multi-state-badge/` | One stable status location changes with the actual operation. Success means prepared or connected only when that operation really succeeded. |
| `lab/elements/card-stack-swipe/` | A real small batch may be a physical stack. A large CSV needs a compact table; a fake pile at idle adds no information. |
| `lab/elements/tooltip-skip-delay/` | Tooltips help scan compact tools, but service names and connection states remain visible. |
| `lab/sites/raycast/` | Tool-scale typography and restrained inset/contact shadows can make functional modules tactile. Do not reproduce its marketing page. |
| `lab/sites/usgraphics/` | Explicit state, useful density and physical edges without layers of frosted cards. Avoid fake OS chrome and miniature type. |
| `lab/sites/rauno/` | The playful interaction should demonstrate useful craft: moving a source or accepting a payload should visibly change the system. |
| `lab/three/watch-honeycomb-drag/meta.js` | Useful negative reference: shrinking peripheral circles are unsuitable when source names and states must remain readable. |
| `lab/three/glass-transmission-sphere/meta.js` | Glass needs meaningful visual context. An unrelated sphere on a plain background would recreate the decoration problem. |
| `lab/elements/liquid-glass-switch/meta.js` | Material is most expressive during manipulation, then rests. This is a better principle than continuous ambient animation. |
| `lab/palettes/offbrand-warm-grey-orange/meta.js` | Warm gray and graphite provide a coherent surface; a small orange active marker can be functional. Verify contrast rather than use the accent for small text. |
| `research/11f-process-craft-dataviz.md` | Ground polish in direct manipulation, invisible details, feedback and actual task completion. |

## Chosen direction: a compact patchboard

Build one instrument-like work surface, not a page with a hero. A central intake tray is the primary object. Source modules can sit around it with shallow physical depth. Thin cables show real relationships to intake. The objects are the interface and the relevant graphic.

The visual system should be consistent: warm light-gray or graphite worktop, solid modules with a narrow bevel and contact shadow, one restrained active accent, readable service identity and a neutral UI family. Primary controls and text remain in HTML. SVG is sufficient for relationships and small geometric details. No decorative orb, stock job illustration, fake desktop chrome or idle animation is needed.

The surface still needs hierarchy and bounds. “No website layout” does not mean forcing users to manage an infinite canvas or discover hidden controls. Default positions should work immediately; dragging allows personal arrangement. On small screens, source objects occupy a compact tray with the same Add and setup actions.

### Universal intake

The same target accepts a pasted/dropped application URL, job text, a background document, CSV or connector tile. Its plain instruction should name the action, for example **“Drop a link, file or text”**. A file-picker button and editable input remain available.

Classify after input, not through a mandatory mode picker. Show the interpretation as a concrete object: `Application link`, `Background document`, or `12 rows · contacts.csv`. If ambiguous, ask one targeted question beside that object. Keep the original payload when opening connectors, retrying an operation or correcting a field.

A CSV preview must show the real mapped recipient, role, company, application URL and missing fields. Automatic mapping can suggest; it must not manufacture missing employer data or turn an email list into pretend completed applications. Reviewable drafts are a useful output even when there is no job URL. Dropping a file is not a send action.

### Source modules

Open a small connector tray from a visible `+` control. Search by service and capability: WhatsApp, email, Tracxn, GitHub, job board, CSV, webhook. A click Add equivalent must do the same useful work as dragging.

Adding a source should auto-connect it to intake. Manual cable routing is optional arrangement, not a setup requirement. The line has meaning only if the source actually exists; moving or removing a tile must update the relationship. Do not show an animated “data flowing” cable for an unconfigured integration.

Use accurate states: **Added**, **Set up**, **Connected**, **Needs attention**. A searchable tile catalogue does not imply every provider supports OAuth or arbitrary live access. A custom source offers the adapter types the backend actually supports, such as a public feed URL, CSV import or authenticated webhook. Label the capability and show only its minimum configuration.

Setup opens from the affected object and returns to it. Failure stays beside the source. A separate full settings page can remain available for advanced changes, but should not be the first experience after adding a connector.

### One or two actions, concretely

**Returning user:** drop/paste → review prepared output. Background is already available. The intake object changes into the result in place, with the actual résumé, selected evidence and mail draft.

**First use:** add résumé/GitHub/background → confirm extracted facts and missing essentials. Avoid a mandatory connection tour, role picker or multi-screen profile questionnaire. Public GitHub data cannot establish education or all contact details; the review must make that clear.

**Add a source:** find and add → complete that source's minimum setup if needed. A manual CSV or job link can work without connecting an account.

These are interaction goals. A provider's actual authentication flow or an unreadable document can require a correction; the UI must expose that accurately instead of promising a fixed number of clicks under all conditions.

## Acceptance criteria for the redesign

1. The opening viewport is a working intake surface, with no promotional hero, decorative résumé card or numbered onboarding banner.
2. URL, pasted text, background document and CSV enter through the same object; interpretation is visible and correctable.
3. Connectors are searchable, addable by click and drag, movable and removable. Names and real configuration states remain legible.
4. Added source objects and cables reflect persistent source data. Changing the arrangement alone does not claim authentication or run a send.
5. Input survives opening connector setup, closing it, changing tools and retrying failures.
6. A source failure identifies the affected object and the repair action. No toast is the only record of a blocking failure.
7. The primary result labels real backend outcomes: imported, drafted, prepared or connected. It does not infer applied, emailed or ATS success from animation or file creation.
8. Dragging has click/keyboard equivalents; focus returns on close; Escape exits transient surfaces; mobile scrolling and text selection work.
9. External file drag is tested separately from internal connector dragging. Paste does not override active text-field editing.
10. Reduced motion removes travel, tilt and bounce while retaining state and selection. Input feedback is immediate and larger transitions are short and interruptible.
11. Inspect desktop and mobile screenshots and actually perform the tasks. Passing type checks and screenshotting an empty page do not establish design quality.

## Reuse boundary

This report records patterns and implementation facts. It does not claim that the surveyed libraries were installed, that their screenshots/assets were copied, or that every suggestion is already implemented. The feature implementation and validation record should identify the pieces actually used and any remaining capability limits.
