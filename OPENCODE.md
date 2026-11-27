# Dragon Defense — Project Configuration

Browser 3D flight-combat game: fly a vintage aircraft, defend a city from dragon
raids. Managed with the OpenCode Game Studios agent structure.

## Technology Stack

- **Engine**: Unity 6000.6.10f1 (Unity 6.6)
- **Language**: C#
- **Build System**: Unity Build Pipeline
- **Asset Pipeline**: Unity Asset Import Pipeline + Addressables
- **Version Control**: not yet initialized for this folder
- **Tests**: Unity Test Framework (NUnit)

> **Note**: The runtime code in this repository is currently a custom React 19 +
> Three.js (React Three Fiber) web stack. This configuration is pinned to Unity 6.6
> by project decision; treat engine-specialist advice as Unity guidance even where
> the existing JavaScript sources differ.

## Engine Version Reference

@docs/engine-reference/unity/VERSION.md

## Project Structure

@.opencode/docs/directory-structure.md

```text
/
├── OPENCODE.md
├── .opencode/              # agents, skills, rules, hooks, docs
├── src/
│   ├── game/               # engine + scene: Scene, City, Dragon, Plane, models, textures
│   ├── ui/                 # HUD, Hangar, MissionMap, MissionSelect, EndOverlay
│   ├── config/             # aircraft, missions, balance data
│   ├── store.js            # Zustand game state
│   └── __tests__/          # Vitest suites
├── models/                 # GLB assets
├── docs/
│   ├── engine-reference/   # Unity 6.6 version, breaking-change and API references
│   └── architecture/       # ADRs
├── production/             # stage, sprint and milestone artifacts
├── tests/                  # test plans and playtest notes
└── UnityCityDestruction/   # separate C# prototype (not the runtime)
```

## Technical Preferences

@.opencode/docs/technical-preferences.md

## Coordination Rules

@.opencode/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction

See `.opencode/docs/design-agent-protocol.md` and
`.opencode/docs/implementation-agent-protocol.md` for the full protocol.

## Coding Standards

@.opencode/docs/coding-standards.md

## Context Management

@.opencode/docs/context-management.md
