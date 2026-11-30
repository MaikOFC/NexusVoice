fn main() {
  // A versão do app vem do package.json (tauri.conf.json aponta para ele). Sem
  // esta linha, o Cargo não roda o build de novo quando só a versão muda, e o
  // .exe fica com a versão antiga nas propriedades do arquivo.
  println!("cargo:rerun-if-changed=../package.json");
  tauri_build::build()
}
