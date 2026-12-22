// TestOrbit 데스크톱 앱: 같이 넣은 node.exe로 로컬 서버(server/index.ts)를 띄우고, 창에서 그 주소를 연다.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::{TcpListener, TcpStream};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Manager, RunEvent};

struct Server(Mutex<Option<Child>>);

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let res = app.path().resource_dir()?;
            let data = app.path().app_data_dir()?;
            // 빈 포트를 하나 받아 서버에 넘긴다 (개발용 4317과 겹치지 않게)
            let port = TcpListener::bind("127.0.0.1:0")?.local_addr()?.port();
            let mut cmd = Command::new(res.join("node.exe"));
            cmd.arg(res.join("server").join("index.ts"))
                .env("PORT", port.to_string())
                .env("TESTORBIT_DATA", &data)
                .current_dir(&res);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: 검은 콘솔 창을 띄우지 않는다
            }
            app.manage(Server(Mutex::new(Some(cmd.spawn()?))));

            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let win = handle.get_webview_window("main").expect("main 창");
                let start = Instant::now();
                while start.elapsed() < Duration::from_secs(20) {
                    if TcpStream::connect(("127.0.0.1", port)).is_ok() {
                        let _ = win.navigate(format!("http://localhost:{port}/#/app").parse().expect("주소"));
                        return;
                    }
                    let exited = handle.state::<Server>().0.lock().unwrap().as_mut().is_none_or(|c| c.try_wait().ok().flatten().is_some());
                    if exited {
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(200));
                }
                let _ = win.eval("document.body.dataset.state = 'failed'");
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("TestOrbit 앱을 만들지 못했습니다");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            // shortcut: 서버가 띄운 ego-browser 자식 프로세스는 같이 끄지 않는다, 실행 중 종료가 문제되면 Job Object로 묶기
            if let Some(mut child) = handle.state::<Server>().0.lock().unwrap().take() {
                let _ = child.kill();
            }
        }
    });
}
