// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

use std::ffi::c_void;
use std::sync::Arc;

use windows::core::w;
use windows::Win32::Foundation::{BOOL, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_USE_IMMERSIVE_DARK_MODE};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::RemoteDesktop::{
    WTSRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, GetWindowLongPtrW,
    RegisterClassW, SetWindowDisplayAffinity, SetWindowLongPtrW, TranslateMessage,
    CREATESTRUCTW, CW_USEDEFAULT, GWLP_USERDATA, HWND_MESSAGE, MSG, WDA_EXCLUDEFROMCAPTURE,
    WDA_NONE, WINDOW_EX_STYLE, WINDOW_STYLE, WM_NCCREATE, WM_WTSSESSION_CHANGE, WNDCLASSW,
    WTS_CONSOLE_DISCONNECT, WTS_SESSION_LOCK, WTS_SESSION_LOGOFF,
};

pub struct WindowSystemPort;

impl WindowSystemPort {
    /// Applies or removes `WDA_EXCLUDEFROMCAPTURE` on the native window handle.
    pub fn set_capture_shield(hwnd: isize, enabled: bool) -> bool {
        if hwnd == 0 {
            return false;
        }
        let affinity = if enabled {
            WDA_EXCLUDEFROMCAPTURE
        } else {
            WDA_NONE
        };
        unsafe { SetWindowDisplayAffinity(HWND(hwnd as *mut c_void), affinity).is_ok() }
    }

    /// Applies `WDA_EXCLUDEFROMCAPTURE` (`0x00000011`) to exclude the window from screen capture.
    pub fn apply_capture_shield(hwnd: isize) -> bool {
        Self::set_capture_shield(hwnd, true)
    }

    /// Enables or disables Windows 11 immersive dark mode frame on the native window handle.
    pub fn set_dark_frame(hwnd: isize, dark: bool) {
        if hwnd == 0 {
            return;
        }
        let use_dark = BOOL(if dark { 1 } else { 0 });
        unsafe {
            let _ = DwmSetWindowAttribute(
                HWND(hwnd as *mut c_void),
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                &use_dark as *const BOOL as *const c_void,
                std::mem::size_of::<BOOL>() as u32,
            );
        }
    }

    /// Enables Windows 11 immersive dark mode frame on the native window handle.
    pub fn apply_dark_frame(hwnd: isize) {
        Self::set_dark_frame(hwnd, true);
    }

    /// Starts a zero-CPU kernel-blocked Win32 message loop (`GetMessageW`) listening for
    /// session lock, logoff, and console disconnect events.
    pub fn start_session_lock_listener(on_lock: Arc<dyn Fn() + Send + Sync>) {
        let _ = std::thread::Builder::new()
            .name("fit_session_lock".to_string())
            .spawn(move || unsafe {
                let hinstance = GetModuleHandleW(None).unwrap_or_default();
                let class_name = w!("FiTSessionLockListenerWindow");

                let wc = WNDCLASSW {
                    lpfnWndProc: Some(session_wnd_proc),
                    hInstance: hinstance.into(),
                    lpszClassName: class_name,
                    ..Default::default()
                };
                let _ = RegisterClassW(&wc);

                let callback_ptr = Box::into_raw(Box::new(on_lock)) as *const c_void;
                let hwnd = match CreateWindowExW(
                    WINDOW_EX_STYLE(0),
                    class_name,
                    w!("FiTSessionLockListener"),
                    WINDOW_STYLE(0),
                    CW_USEDEFAULT,
                    CW_USEDEFAULT,
                    0,
                    0,
                    HWND_MESSAGE,
                    None,
                    hinstance,
                    Some(callback_ptr),
                ) {
                    Ok(h) => h,
                    Err(_) => {
                        drop(Box::from_raw(callback_ptr as *mut Arc<dyn Fn() + Send + Sync>));
                        return;
                    }
                };

                if WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION).is_err() {
                    return;
                }

                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            });
    }
}

unsafe extern "system" fn session_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if msg == WM_NCCREATE {
        let createstruct = &*(lparam.0 as *const CREATESTRUCTW);
        if !createstruct.lpCreateParams.is_null() {
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, createstruct.lpCreateParams as isize);
        }
        return DefWindowProcW(hwnd, msg, wparam, lparam);
    }

    if msg == WM_WTSSESSION_CHANGE {
        let event = wparam.0 as u32;
        if event == WTS_SESSION_LOCK
            || event == WTS_SESSION_LOGOFF
            || event == WTS_CONSOLE_DISCONNECT
        {
            let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *const Arc<dyn Fn() + Send + Sync>;
            if !ptr.is_null() {
                let cb = &*ptr;
                cb();
            }
        }
        return LRESULT(0);
    }

    DefWindowProcW(hwnd, msg, wparam, lparam)
}
