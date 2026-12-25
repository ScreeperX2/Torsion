pub mod commands;
pub mod cube;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            commands::validate_cube_cmd,
            commands::solve_cube_cmd,
            commands::apply_moves_cmd,
            commands::scramble_cube_cmd,
            commands::get_move_catalog_cmd,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Torsion");
}
