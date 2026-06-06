Set shell = CreateObject("WScript.Shell")
root = "C:\Users\julio\Documents\Codex\2026-05-28\files-mentioned-by-the-user-whatsapp"
command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & root & "\manter-online.ps1"""
shell.Run command, 0, False
