# Branching & Protection Rules

This repository follows a three-tier branching model:

- **`main`**: Production-ready code. Deployments to production are triggered by annotated release tags (`v*.*.*`).
- **`develop`**: Integration branch for staging. Merging into `develop` triggers staging deployment.
- **`feature/*`**: Short-lived branches created from `develop` (or `main` during Phase 0) for each phase or feature.

## Recommended GitHub Repository Branch Protection Rules

Configure these under **Settings -> Branches -> Branch protection rules**:

1. **`main`**
   - Require a pull request before merging (at least 1 approval).
   - Require status checks to pass before merging: `lint-typecheck-test` (from `CI`).
   - Require branches to be up to date before merging.
   - Do not allow bypassing the above settings.
   - Restrict direct pushes (no force pushes, no deletions).

2. **`develop`**
   - Require a pull request before merging.
   - Require status checks to pass before merging: `lint-typecheck-test` (from `CI`).
   - Require branches to be up to date before merging.
   - Restrict direct pushes (no force pushes, no deletions).

3. **`feature/*`**
   - Naming convention: `feature/<short-kebab-description>` (e.g., `feature/phase-0-foundation`, `feature/phase-1-auth`).
