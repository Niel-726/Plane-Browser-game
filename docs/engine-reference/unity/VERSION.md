# Unity — Version Reference

| Field | Value |
|-------|-------|
| **Engine Version** | Unity 6000.6.10f1 (Unity 6.6) |
| **Release Date** | Nov 19, 2026 |
| **Project Pinned** | 2026-11-23 |
| **LLM Knowledge Cutoff** | May 2025 |
| **Risk Level** | **HIGH** — version is beyond LLM training data |

## Why this is HIGH risk

Training data reliably covers Unity through approximately 2023.x / early 6000.x.
Unity 6.1 through 6.6 introduced breaking changes, removed APIs, and new
subsystems that are not in the model's training data. Always consult the
reference files in this directory before suggesting engine code.

## Pinned version

- **Editor**: `6000.6.10f1`
- **Release channel**: Unity 6.6 (current stable at time of pinning)
- **Verification source**: [Unity 6.6.10f1 release page](https://unity.com/releases/editor/whats-new/6000.6.10f1)
- **Documentation set**: [Unity 6.6 User Manual](https://docs.unity.com/en-us/engine/6000.6/manual)

## Reference files

| File | Purpose |
|------|---------|
| `breaking-changes.md` | Version-by-version upgrade breakages from 6.0 LTS to 6.6 |
| `deprecated-apis.md` | "Don't use X → use Y" replacement tables |
| `current-best-practices.md` | Practices introduced or changed after the training cutoff |

## Primary official sources

- [Upgrade Unity](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides)
- [Upgrade to Unity 6.6](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides/upgrade-guide-unity66)
- [Upgrade to Unity 6.5](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides/upgrade-guide-unity65)
- [Upgrade to Unity 6.4](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides/upgrade-guide-unity64)
- [Upgrade to Unity 6.3 LTS](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides/upgrade-guide-unity63)
- [Upgrade to Unity 6.2](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides/upgrade-guide-unity62)
- [Upgrade to Unity 6.1](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides/upgrade-guide-unity61)
- [Upgrade to Unity 6.0 LTS](https://docs.unity.com/en-us/engine/6000.6/manual/upgrade-guides/upgrade-guide-unity6)
- [What's new in Unity 6.6](https://docs.unity.com/en-us/engine/6000.6/manual/whats-new/unity66)

## Upstream watch

- **2026-11-23**: Unity 6.7 (6000.7) exists as a **Beta** release. It is not stable,
  and its upgrade guide is not yet published ("More information about its new
  features and how to upgrade your existing projects will be published when Unity
  6.7 exits beta"). The project stays pinned to **Unity 6000.6.10f1**, the current
  stable release. Re-check when 6.7 exits beta.

## Maintenance

Run `/setup-engine refresh` to re-verify the version and update these files.
Every file in this directory carries a "Last verified" date.

---

Last verified: 2026-11-23
