//! Secure home for the key that seals Kizuna's encryption keys on Windows.
//! A random 32-byte key is kept in Windows Credential Manager (encrypted by Windows for the signed-in user via DPAPI).
//! Nothing here is ever logged, and errors never include the key.

#[cfg(windows)]
mod imp {
    use keyring::Entry;
    const SERVICE: &str = "app.kizuna.desktop";
    const USER: &str = "e2ee-data-key-v1";

    fn entry() -> Result<Entry, String> {
        Entry::new(SERVICE, USER).map_err(|_| "The Windows credential store couldn't be opened.".to_string())
    }

    fn hex(bytes: &[u8]) -> String {
        bytes.iter().map(|b| format!("{:02x}", b)).collect()
    }

    pub fn get_or_create() -> Result<String, String> {
        let e = entry()?;
        match e.get_password() {
            Ok(k) if k.len() == 64 => Ok(k),
            Ok(_) => Err("The stored key is damaged. Reset encryption on this device.".to_string()),
            Err(keyring::Error::NoEntry) => {
                let mut buf = [0u8; 32];
                getrandom::getrandom(&mut buf).map_err(|_| "Couldn't create a key on this PC.".to_string())?;
                let k = hex(&buf);
                e.set_password(&k).map_err(|_| "Couldn't save the key in the Windows credential store.".to_string())?;
                Ok(k)
            }
            Err(_) => Err("The Windows credential store couldn't be read.".to_string()),
        }
    }

    pub fn reset() -> Result<(), String> {
        match entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err("Couldn't reset the Windows credential store entry.".to_string()),
        }
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn get_or_create() -> Result<String, String> { Err("Secure key storage isn't available on this system.".to_string()) }
    pub fn reset() -> Result<(), String> { Ok(()) }
}

#[tauri::command]
pub fn vault_get_key() -> Result<String, String> { imp::get_or_create() }

#[tauri::command]
pub fn vault_reset() -> Result<(), String> { imp::reset() }
