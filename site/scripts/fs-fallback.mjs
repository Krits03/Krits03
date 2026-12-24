import fs from "node:fs"

const originalCopyFileSync = fs.copyFileSync

fs.copyFileSync = function copyFileSyncWithFallback(src, dest, flags) {
  try {
    return originalCopyFileSync.call(this, src, dest, flags)
  } catch (error) {
    if (
      error &&
      (error.code === "EPERM" ||
        error.code === "EXDEV" ||
        error.code === "ENOSYS")
    ) {
      fs.writeFileSync(dest, fs.readFileSync(src))
      return undefined
    }
    throw error
  }
}
