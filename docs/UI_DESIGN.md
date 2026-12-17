# Link-first interface

The default screen asks for an application link. A source connection and pasted job post are secondary entry points. Background is the second input, collected once; a complete saved profile is reused automatically. There is no role-selection step. Structured job pages can proceed directly to preparation; incomplete or heuristic page extraction opens the missing-details review.

The result contains a real resume preview, a keyboard-accessible flip to the saved email draft, PDF/LaTeX download, and links to the employer page, form assistant and resume studio. Preparation records **Prepared**, never a website submission. Resume and email wording use existing verified facts. Model-proposed rewrites remain in the advanced review tool.

The header exposes the tracker and one workspace menu. Connections, leads, profile/evidence, the form assistant and the drag/drop studio are opened on demand. The current input/result stays mounted while these tools are open. Browser Back/Forward follows the tool view. Advanced routes are `#tracker`, `#leads`, `#resume`, `#profile`, `#sources` and `#autofill`; root and `#apply` show the main flow.

## References consulted

The user's local Design Lab was read without modifying it:

- `design-library/lab/CONTRACT.md`: interaction quality and keyboard/reduced-motion expectations.
- `design-library/research/11-design-canon.md`: progressive disclosure, one task per screen and recovery without erasing input.
- `design-library/research/11c-interaction-motion.md`: short feedback and reduced spatial movement when requested.
- `lab/elements/ticket-tilt-glare/`: restrained pointer tilt, shallow perspective, readable content.
- `lab/elements/ios-app-folder-open/`: reveal tools only when requested.
- `lab/elements/card-stack-swipe/`: depth cues paired with visible buttons; no drag-only functionality.

Public repository references:

| Reference | Useful pattern | Constraint addressed here |
| --- | --- | --- |
| [React Bits TiltedCard](https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/TiltedCard/TiltedCard.jsx) | Pointer position mapped to perspective rotation | Small rotation range, pointer reset, reduced-motion flattening, native button to flip. |
| [Magic UI](https://github.com/magicuidesign/magicui) | Layered document/card presentation and small feedback states | One primary action, real artifact on completion, no collection of competing animated widgets. |
| [Motion](https://github.com/motiondivision/motion) | State transitions and gesture feedback | Native CSS is sufficient for this interaction; no animation dependency added. |

The interpretation and code are original to this app. No private study artwork or copied site assets were incorporated. The card uses HTML/CSS transforms and Lucide icons. The decorative layers do not carry required controls. Keyboard users can complete the flow and flip the preview; touch users can use the studio's add/reorder controls. Reduced motion removes tilt and spatial entry animations.

## Background imports and limits

- PDF/DOCX text extraction runs in the authenticated local document service; Python's ZIP/XML standard library handles DOCX and Poppler handles PDF. Files are limited to 600 KB in the UI. Image-only or encrypted documents require a text export; OCR is not implemented.
- Resume text extraction is heuristic. Contact details, all extracted entries, education and skills are available for review before saving; the confirmation starts unchecked. The original text is retained as evidence after confirmation. Existing saved projects survive a merge.
- GitHub reads public metadata only: up to 12 described non-fork repositories from the latest 30, or one supplied repository. It does not infer ownership contributions, private email, education or work history. A resume can supplement those facts.
- Job URLs use Greenhouse, Lever and Ashby public posting APIs, or structured `JobPosting` data/page text. Login-only and script-only pages may require pasted JD text or extension capture.
- Public imports require HTTPS, reject IP/private destinations, validate DNS answers and revalidate redirects. The local document service supplies native DNS resolution because the preview runtime cannot reach external DoH endpoints. Workers can use its documented [Node DNS compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/dns/) when no service is configured. DNS checks do not pin the later fetch's socket; this remains a personal experiment rather than a hardened general-purpose public URL proxy.

## Verification

`scripts/check-two-step-ui.mjs` covers the current landing screen, pointer and keyboard interactions, tool navigation and state retention, review-before-save, mobile width, reduced motion, the real preparation/PDF/tracker path, carrying the chosen application into advanced tools, and a visitor with no saved profile. Its remote job fetch is a marked fixture; project selection and artifact production use the local APIs. Fixture records are removed by UUID afterward. No employer form or email is sent.

`scripts/check-intake-api.mjs` exercises real document extraction, a public GitHub repository and a live Ashby job link without saving imported background or applying. `tests/intake.test.mjs` covers extraction and address policy. `scripts/check-resume-drop.mjs` continues to verify actual drops onto the resume page.
