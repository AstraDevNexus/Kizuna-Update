fn main() {
    // Re-embed the Windows icon / resources whenever the icon files change,
    // otherwise Cargo can keep an older cached icon in the .exe.
    println!("cargo:rerun-if-changed=icons");
    println!("cargo:rerun-if-changed=tauri.conf.json");
    tauri_build::build()
}
