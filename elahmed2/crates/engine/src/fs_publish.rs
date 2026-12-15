use std::path::Path;

// Neither std::fs::rename (replacement semantics) nor a prior exists() test is a
// no-clobber publication primitive. Use the OS primitive without a replace flag.
#[cfg(target_os = "linux")]
pub(crate) fn publish_noreplace(from: &Path, to: &Path) -> std::io::Result<()> {
    use std::ffi::{c_char, c_int, CString};
    use std::os::unix::ffi::OsStrExt;
    unsafe extern "C" {
        fn renameat2(
            old_dir: c_int,
            old: *const c_char,
            new_dir: c_int,
            new: *const c_char,
            flags: u32,
        ) -> c_int;
    }
    let from = CString::new(from.as_os_str().as_bytes())?;
    let to = CString::new(to.as_os_str().as_bytes())?;
    // AT_FDCWD=-100; RENAME_NOREPLACE=1. Both C strings live through this syscall.
    if unsafe { renameat2(-100, from.as_ptr(), -100, to.as_ptr(), 1) } == 0 {
        Ok(())
    } else {
        Err(std::io::Error::last_os_error())
    }
}
#[cfg(windows)]
pub(crate) fn publish_noreplace(from: &Path, to: &Path) -> std::io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn MoveFileExW(from: *const u16, to: *const u16, flags: u32) -> i32;
    }
    fn wide(p: &Path) -> std::io::Result<Vec<u16>> {
        let mut v: Vec<u16> = p.as_os_str().encode_wide().collect();
        if v.contains(&0) {
            return Err(std::io::ErrorKind::InvalidInput.into());
        }
        v.push(0);
        Ok(v)
    }
    let from = wide(from)?;
    let to = wide(to)?;
    // MOVEFILE_WRITE_THROUGH only, never MOVEFILE_REPLACE_EXISTING or COPY_ALLOWED.
    if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), 8) } != 0 {
        Ok(())
    } else {
        Err(std::io::Error::last_os_error())
    }
}
#[cfg(not(any(windows, target_os = "linux")))]
pub(crate) fn publish_noreplace(_: &Path, _: &Path) -> std::io::Result<()> {
    Err(std::io::ErrorKind::Unsupported.into())
}
