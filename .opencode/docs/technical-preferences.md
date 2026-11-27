# Technical Preferences

<!-- Populated for this project. Updated as decisions are made throughout development. -->
<!-- All agents reference this file for project-specific standards and conventions. -->

## Engine & Language

- **Engine**: Unity 6000.6.10f1 (Unity 6.6)
- **Language**: C#
- **Scripting backend**: IL2CPP for Player builds, Mono for Editor iteration
- **Render pipeline**: Universal Render Pipeline (URP) with Render Graph
- **Build System**: Unity Build Pipeline
- **Asset Pipeline**: Unity Asset Import Pipeline + Addressables (content directories)
- **Input**: Input System package with `.inputactions` assets
- **UI**: UI Toolkit (`UxmlElement` / `UxmlAttribute`), UGUI for world-space needs
- **Version control**: not yet initialized for this folder

## Naming Conventions

- **Classes**: PascalCase (e.g., `PlayerController`)
- **Public fields/properties**: PascalCase (e.g., `MoveSpeed`)
- **Private fields**: _camelCase (e.g., `_moveSpeed`)
- **Methods**: PascalCase (e.g., `TakeDamage()`)
- **Files**: PascalCase matching the class (e.g., `PlayerController.cs`)
- **Interfaces**: `I` prefix PascalCase (e.g., `IDamageable`)
- **Constants**: PascalCase or UPPER_SNAKE_CASE
- **Serialized inspector fields**: `[SerializeField] private _camelCase`
- **Assembly definitions**: one `.asmdef` per code folder

## Performance Budgets

[TO BE CONFIGURED]

Typical targets: 60fps / 16.6ms frame budget. Want to set these now? Yes

## Testing

- **Framework**: Unity Test Framework (NUnit) — EditMode and PlayMode tests
- **Performance tests**: `Unity.PerformanceTesting` (core package in Unity 6.6)
- **Coverage target**: [TO BE CONFIGURED]
- **Required tests**: [TO BE CONFIGURED]

## Forbidden Patterns

[TO BE CONFIGURED]

Baseline from Unity 6.6 references:

- Dynamic batching (removed — use SRP Batcher, GPU instancing, static batching)
- URP Compatibility Mode (removed — use Render Graph)
- `Object.FindObjectsOfType` / `FindObjectOfType`
- Legacy `GameObject.rigidbody`-style shorthand component accessors
- Storing `EntityId` in an `int`
- `DEVELOPMENT_BUILD` / `UNITY_64` in new code (removal scheduled for 6.8)
- UXML Factory/Traits in new UI Toolkit controls

## Allowed Libraries / Addons

[TO BE CONFIGURED]

Engine-provided core packages available in Unity 6.6 include Cinemachine 3,
Timeline, Animation Rigging, and the Performance Testing API. Confirm all other
third-party packages with the technical-director before adoption.

## Version Awareness

Before suggesting engine APIs, read:

- `docs/engine-reference/unity/VERSION.md`
- `docs/engine-reference/unity/deprecated-apis.md`
- `docs/engine-reference/unity/breaking-changes.md`

Unity 6.6 is beyond the model's training data. Verify uncertain APIs against the
official documentation in `docs/engine-reference/unity/`.
