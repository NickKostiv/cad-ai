# cad-ai — Project Context

## Idea

"The 3D printer idea, but in metal." A person without engineering knowledge describes an item for the home, a car or anything else. AI turns the description into a manufacturable part, and a supplier laser-cuts, folds and welds it.

## People

- **Nick (Mykola)**: the owner in these docs. Development.
- **Adam**: partner, author of the idea. Does the front-end design. Plans to work with local businesses in Poole, UK, and adapt the platform to their products.

## Audience

1. End users: ordinary consumers. They know what they want to hold, hang or cover. They do not know bend radius, tolerance or DXF.
2. Local businesses whose products the platform is adapted to. Which one comes first is not known.

## Core flow (MVP, proposed)

1. The user describes the item in plain words.
2. The assistant picks a part template and asks for missing sizes, in plain language.
3. The user confirms the parameters in a form.
4. Deterministic code validates them against the supplier's limits and builds the geometry.
5. The user sees a 3D preview with dimensions.
6. The user downloads the files, or sends a request that a person forwards to the supplier by hand.

## Principles

- **AI is the interface, not the source of geometry.** It maps words to a template and parameters. Code builds the part.
- **No limit without a source.** Bend radius, hole distance and sheet thickness come from the supplier's own document.
- **Plain language.** Every technical term the user must see is explained where it appears.
- **Honest about strength.** The app does not claim that a part is safe or will hold a load.

## Open decisions

The list is in [CLAUDE.md](CLAUDE.md) "Open decisions".
