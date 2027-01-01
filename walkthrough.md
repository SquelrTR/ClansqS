# Security Summary

**Reviewed Files**: 9
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Redirect Host Validation | `electron/main.cjs` | 268 | GitHub API JSON fetches followed redirects without verifying the destination host. | Medium | Fixed | Added `isAllowedGitHubApiHost` checking HTTPS and allowed GitHub hosts on both initial requests and every redirect target. |
| Renderer Navigation Guard | `electron/main.cjs` | 485 | External navigation inside the main window was not intercepted by a `will-navigate` handler. | Medium | Fixed | Added a `will-navigate` guard allowing only the app origin/local bundle and routing external HTTP(S) URLs to the system browser. |
| App Uninstall Command Allowlist | `electron/main.cjs` | 1690 | `kp:uninstall-app` passed a renderer-supplied uninstall command string directly to `cmd.exe`. | High | Fixed | Cached verified Registry uninstall commands in `fetchRegistryUninstallList` and rejected any command not present in Windows Registry. |
| Temp & Driver Folder Confinement | `electron/main.cjs` | 1835 | `kp:open-path` used a loose substring match (`includes('kurulumpro')`) and lacked a trailing separator check on the temp folder. | Medium | Fixed | Enforced strict `path.resolve` confinement inside `os.tmpdir() + path.sep` or exact match against `lastExportedDriverFolder`. |
| Winget ID & Script Escaping | `src/components/AddItemModal.tsx`, `src/utils/scripts.ts`, `src/App.tsx` | 91 | Imported backups or custom items could carry malformed URLs or invalid `wingetId` characters into generated `.ps1`/`.bat` scripts. | Medium | Fixed | Added strict `^[A-Za-z0-9._+-]+$` validation on custom item creation, JSON backup import, and script generation along with HTTP/HTTPS URL verification. |
| Safe Browser Window Links | `src/components/ScriptDrawer.tsx` | 127 | Manual URL opening called `window.open` directly without re-checking the URL protocol. | Low | Fixed | Parsed each URL with `new URL()` and allowed only `http:` and `https:` protocols. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Electron Renderer Isolation | `electron/main.cjs` | Runs with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`. |
| External Link Handling | `electron/main.cjs` | Denies all `window.open` popups inside Electron and permits only validated `http:`/`https:` links in the OS browser. |
| Self-Update Package Verification | `electron/main.cjs` | Restricts update downloads to HTTPS GitHub release hosts and verifies archive/installer extensions and sizes before applying. |
| Dependency Status | `package.json`, `bun.lock` | Checked via `bun audit`; no runtime browser exploits exposed, 5 build-time dev/PWA toolchain advisories noted (`glob`/`minimatch` inside `vite-plugin-pwa`). |

## PoC Verification

### Unverified Command in `kp:uninstall-app`
#### Summary
| Field | Value |
|---|---|
| Issue Type | Arbitrary Command Execution via IPC |
| Impact | High |
| Affected File | `electron/main.cjs:1680` |
| Test Scenario | Calling `window.kurulumNative.uninstallApp("calc.exe & whoami")` |

#### How It Was Fixed
The IPC handler now validates the requested string against the set of real `UninstallString` entries queried directly from Windows Registry Uninstall keys (`fetchRegistryUninstallList`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `"calc.exe & whoami"` arrives at `ipcMain.handle('kp:uninstall-app')` | Input enters handler |
| 2 | `allowedUninstallCommands.has(raw)` checks cached Registry entries and refreshes `fetchRegistryUninstallList()` | Not present in Windows Registry |
| 3 | Handler returns `{ ok: false, error: '...' }` before spawning `cmd.exe` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Only genuine uninstall commands registered in Windows Registry can be launched.

### Loose Folder Matching in `kp:open-path`
#### Summary
| Field | Value |
|---|---|
| Issue Type | Path Confinement Bypass |
| Impact | Medium |
| Affected File | `electron/main.cjs:1835` |
| Test Scenario | Calling `window.kurulumNative.openPath("C:\\kurulumpro\\..\\Windows\\System32")` |

#### How It Was Fixed
Removed the substring `.includes('kurulumpro')` check and enforced `resolved.startsWith(tmpDir + path.sep)` or exact equality with `lastExportedDriverFolder`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Path arrives at `ipcMain.handle('kp:open-path')` | Input enters handler |
| 2 | `path.resolve` normalizes path to `C:\Windows\System32` | Traversal segments resolved |
| 3 | `inTmp` and `isExportedDriverDir` both evaluate to `false` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Arbitrary filesystem paths outside the system temp folder or verified driver export destination are rejected.
