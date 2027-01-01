import type { CatalogItem, DnsPreset, OptimizationTweak } from '../types';
import { createZipBlob } from './zip';

const UTF8_BOM = '\uFEFF';
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBytesBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[a >> 2];
    out += B64_CHARS[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? B64_CHARS[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[c & 63] : '=';
  }
  return out;
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return encodeBytesBase64(bytes);
}

function encodePowerShellBase64(script: string): string {
  const bytes = new Uint8Array(script.length * 2);
  for (let i = 0; i < script.length; i += 1) {
    const code = script.charCodeAt(i);
    bytes[i * 2] = code & 0xff;
    bytes[i * 2 + 1] = (code >>> 8) & 0xff;
  }
  return encodeBytesBase64(bytes);
}

function safePsText(value: string): string {
  return value.replace(/"/g, "'").replace(/`/g, '').replace(/\r?\n/g, ' ');
}

function safeCmdText(value: string): string {
  return value
    .replace(/\r?\n/g, ' ')
    .replace(/\^/g, '^^')
    .replace(/&/g, '^&')
    .replace(/\|/g, '^|')
    .replace(/</g, '^<')
    .replace(/>/g, '^>')
    .replace(/\(/g, '^(')
    .replace(/\)/g, '^)')
    .replace(/%/g, '%%');
}

function escapeSingleQuotedPs(value: string): string {
  return value.replace(/'/g, "''").replace(/\r?\n/g, ' ');
}

function safeWingetId(raw?: string): string | null {
  const trimmed = String(raw || '').trim();
  return /^[A-Za-z0-9._+-]+$/.test(trimmed) ? trimmed : null;
}

function safeScriptUrl(raw?: string): string | null {
  try {
    const parsed = new URL(String(raw || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildPowerShellScript(
  items: CatalogItem[],
  tweaks: OptimizationTweak[],
  options: { openManualDrivers: boolean; dnsPreset?: DnsPreset | null }
): string {
  const wingetItems = items.filter((i) => Boolean(safeWingetId(i.wingetId)));
  const manualItems = items.filter((i) => !safeWingetId(i.wingetId));
  const dateStr = new Date().toLocaleDateString('tr-TR');

  const lines: string[] = [
    '# Kurulum Pro — Format Sonrasi Otomatik Kurulum ve Optimizasyon Betigi',
    `# Tarih: ${dateStr}`,
    '# Calistirma: PowerShell (Yonetici olarak) penceresinde calistirin.',
    '',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$ErrorActionPreference = "Continue"',
    'Write-Host ""',
    'Write-Host "Kurulum Pro betigi baslatildi." -ForegroundColor Cyan',
    'Write-Host ""',
    '',
  ];

  if (wingetItems.length > 0) {
    lines.push('# 1. Resmi Paketler (Microsoft Winget)');
    lines.push('if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {');
    lines.push('  Write-Host "Winget bulunamadi. Microsoft Store uzerinden App Installer guncelleyin." -ForegroundColor Yellow');
    lines.push('} else {');
    for (const item of wingetItems) {
      const wgId = safeWingetId(item.wingetId);
      if (!wgId) continue;
      lines.push(`  Write-Host "Kuruluyor: ${safePsText(item.name)}" -ForegroundColor White`);
      lines.push(
        `  winget install --id "${wgId}" --exact --silent --accept-package-agreements --accept-source-agreements`
      );
    }
    lines.push('}');
    lines.push('');
  }

  if (options.openManualDrivers && manualItems.length > 0) {
    lines.push('# 2. Resmi Web Sitelerini Tarayicida Ac (Manuel Surucu / Uygulama)');
    for (const item of manualItems) {
      const url = safeScriptUrl(item.officialUrl);
      if (!url) continue;
      lines.push(`Write-Host "Resmi site aciliyor: ${safePsText(item.name)}" -ForegroundColor Gray`);
      lines.push(`Start-Process "${safePsText(url)}"`);
    }
    lines.push('');
  }

  if (options.dnsPreset) {
    lines.push(`# 3. DNS Yapilandirmasi (${safePsText(options.dnsPreset.name)})`);
    lines.push(options.dnsPreset.powershellCommand);
    lines.push('');
  }

  if (tweaks.length > 0) {
    lines.push(`# ${options.dnsPreset ? '4' : '3'}. Temizlik ve Sistem Optimizasyonlari`);
    for (const tweak of tweaks) {
      lines.push(`# ${safePsText(tweak.title)}`);
      lines.push(tweak.powershellCommand);
      lines.push('');
    }
  }

  lines.push('Write-Host ""');
  lines.push('Write-Host "Tum secili islemler tamamlandi." -ForegroundColor Green');
  lines.push('Read-Host "Kapatmak icin Enter tusuna basin"');

  return lines.join('\r\n');
}

function buildFindPowerShellLines(): string[] {
  return [
    'set "PS_EXE="',
    'if exist "%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" set "PS_EXE=%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if not defined PS_EXE if exist "%SystemRoot%\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe" set "PS_EXE=%SystemRoot%\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if not defined PS_EXE if exist "%ProgramFiles%\\PowerShell\\7\\pwsh.exe" set "PS_EXE=%ProgramFiles%\\PowerShell\\7\\pwsh.exe"',
    'if not defined PS_EXE if exist "%ProgramFiles%\\PowerShell\\7-preview\\pwsh.exe" set "PS_EXE=%ProgramFiles%\\PowerShell\\7-preview\\pwsh.exe"',
    'if not defined PS_EXE if exist "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" set "PS_EXE=C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if not defined PS_EXE for /f "delims=" %%P in (\'where powershell.exe 2^>nul\') do if not defined PS_EXE set "PS_EXE=%%P"',
    'if not defined PS_EXE for /f "delims=" %%P in (\'where pwsh.exe 2^>nul\') do if not defined PS_EXE set "PS_EXE=%%P"',
    '',
    'set "NET_EXE=net"',
    'if exist "%SystemRoot%\\System32\\net.exe" set "NET_EXE=%SystemRoot%\\System32\\net.exe"',
    'set "CERTUTIL_EXE=certutil"',
    'if exist "%SystemRoot%\\System32\\certutil.exe" set "CERTUTIL_EXE=%SystemRoot%\\System32\\certutil.exe"',
    'set "WINGET_EXE=winget"',
    'if exist "%LOCALAPPDATA%\\Microsoft\\WindowsApps\\winget.exe" set "WINGET_EXE=%LOCALAPPDATA%\\Microsoft\\WindowsApps\\winget.exe"',
  ];
}

export function buildBatchScript(
  items: CatalogItem[],
  tweaks: OptimizationTweak[],
  options: { openManualDrivers: boolean; dnsPreset?: DnsPreset | null }
): string {
  const wingetItems = items.filter((i) => Boolean(safeWingetId(i.wingetId)));
  const manualItems = items.filter((i) => !safeWingetId(i.wingetId));

  const lines: string[] = [
    '@echo off',
    'title Kurulum Pro - Format Sonrasi Kurulum',
    ...buildFindPowerShellLines(),
    'echo.',
    'echo Kurulum Pro baslatiliyor...',
    'echo.',
  ];

  if (wingetItems.length > 0) {
    lines.push('echo === Resmi Uygulama ve Calisma Zamanlari ===');
    for (const item of wingetItems) {
      const wgId = safeWingetId(item.wingetId);
      if (!wgId) continue;
      lines.push(`echo Kuruluyor: ${safeCmdText(item.name)}`);
      lines.push(
        `"%WINGET_EXE%" install --id "${wgId}" --exact --silent --accept-package-agreements --accept-source-agreements`
      );
    }
    lines.push('echo.');
  }

  if (options.openManualDrivers && manualItems.length > 0) {
    lines.push('echo === Resmi Surucu ve Uygulama Siteleri Aciliyor ===');
    for (const item of manualItems) {
      const url = safeScriptUrl(item.officialUrl);
      if (!url) continue;
      lines.push(`start "" "${safeCmdText(url)}"`);
    }
    lines.push('echo.');
  }

  if (options.dnsPreset) {
    const encoded = encodePowerShellBase64(options.dnsPreset.powershellCommand);
    lines.push(`echo === DNS Ayarlaniyor: ${safeCmdText(options.dnsPreset.name)} ===`);
    lines.push('if defined PS_EXE (');
    lines.push(`  "%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`);
    lines.push(') else (');
    lines.push('  echo UYARI: PowerShell bulunamadi, DNS adimi atlandi.');
    lines.push(')');
    lines.push('echo.');
  }

  if (tweaks.length > 0) {
    lines.push('echo === Temizlik ve Optimizasyon ===');
    for (const tweak of tweaks) {
      const encoded = encodePowerShellBase64(tweak.powershellCommand);
      lines.push(`echo Uygulaniyor: ${safeCmdText(tweak.title)}`);
      lines.push('if defined PS_EXE (');
      lines.push(`  "%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`);
      lines.push(') else (');
      lines.push('  echo UYARI: PowerShell bulunamadi, bu ayar atlandi.');
      lines.push(')');
    }
    lines.push('echo.');
  }

  lines.push('echo Tamamlandi. Pencereyi kapatmak icin bir tusa basin.');
  lines.push('pause');
  return lines.join('\r\n');
}

/**
 * Generates a dark-themed native Windows Forms GUI setup wizard in PowerShell (.ps1)
 * with automatic console fallback so it works on every Windows 10/11 PC.
 */
export function buildFullSetupWizardPs1(
  items: CatalogItem[],
  tweaks: OptimizationTweak[],
  options: {
    openManualDrivers: boolean;
    dnsPreset?: DnsPreset | null;
    createRestorePoint: boolean;
  }
): string {
  const wingetItems = items.filter((i) => Boolean(safeWingetId(i.wingetId)));
  const manualItems = options.openManualDrivers ? items.filter((i) => !safeWingetId(i.wingetId)) : [];

  const taskObjects: string[] = [];

  if (options.createRestorePoint) {
    taskObjects.push(
      `@{ Kind='restore'; Label='Sistem Geri Yukleme Noktasi olustur'; Detail='Islemlerden once guvenli donus noktasi'; Id=''; Url=''; Cmd='' }`
    );
  }
  for (const item of wingetItems) {
    const wgId = safeWingetId(item.wingetId) || '';
    const safeUrl = safeScriptUrl(item.officialUrl) || '';
    taskObjects.push(
      `@{ Kind='winget'; Label='${escapeSingleQuotedPs(item.name)}'; Detail='Winget: ${escapeSingleQuotedPs(wgId)}'; Id='${escapeSingleQuotedPs(wgId)}'; Url='${escapeSingleQuotedPs(safeUrl)}'; Cmd='' }`
    );
  }
  for (const item of manualItems) {
    const safeUrl = safeScriptUrl(item.officialUrl);
    if (!safeUrl) continue;
    taskObjects.push(
      `@{ Kind='url'; Label='Resmi Site Ac: ${escapeSingleQuotedPs(item.name)}'; Detail='${escapeSingleQuotedPs(safeUrl)}'; Id=''; Url='${escapeSingleQuotedPs(safeUrl)}'; Cmd='' }`
    );
  }
  if (options.dnsPreset) {
    const dnsB64 = encodeUtf8Base64(options.dnsPreset.powershellCommand);
    taskObjects.push(
      `@{ Kind='cmd'; Label='DNS Ayarla: ${escapeSingleQuotedPs(options.dnsPreset.name)}'; Detail='${escapeSingleQuotedPs(options.dnsPreset.primary)} / ${escapeSingleQuotedPs(options.dnsPreset.secondary)}'; Id=''; Url=''; Cmd='${dnsB64}' }`
    );
  }
  for (const tweak of tweaks) {
    const cmdB64 = encodeUtf8Base64(tweak.powershellCommand);
    taskObjects.push(
      `@{ Kind='cmd'; Label='${escapeSingleQuotedPs(tweak.title)}'; Detail='${escapeSingleQuotedPs(tweak.group)}'; Id=''; Url=''; Cmd='${cmdB64}' }`
    );
  }

  return [
    '# Kurulum Pro - Windows PC Kurulum Sihirbazi (GUI + Konsol Destekli)',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$ErrorActionPreference = "Continue"',
    '',
    '$tasks = @(',
    taskObjects.map((t) => `  ${t}`).join(',\r\n'),
    ')',
    '',
    '$desktopPath = [Environment]::GetFolderPath("Desktop")',
    '$reportPath = Join-Path $desktopPath "KurulumPro-Rapor.txt"',
    '$reportLines = New-Object System.Collections.Generic.List[string]',
    '',
    'function Decode-Utf8B64([string]$b64) {',
    '  if ([string]::IsNullOrEmpty($b64)) { return "" }',
    '  return [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($b64))',
    '}',
    '',
    'function Invoke-SetupTask($task, [scriptblock]$logFn) {',
    '  $kind = $task.Kind',
    '  if ($kind -eq "restore") {',
    '    & $logFn "Sistem Geri Yukleme Noktasi olusturuluyor..."',
    '    try {',
    '      Enable-ComputerRestore -Drive "$env:SystemDrive\\" -ErrorAction SilentlyContinue',
    '      Checkpoint-Computer -Description "Kurulum Pro Oncesi" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop',
    '      & $logFn "  [OK] Geri yukleme noktasi olusturuldu."',
    '    } catch {',
    '      & $logFn ("  [BILGI] Geri yukleme noktasi atlandi: " + $_.Exception.Message)',
    '    }',
    '    return',
    '  }',
    '  if ($kind -eq "winget") {',
    '    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {',
    '      & $logFn ("  [UYARI] Winget bulunamadi! Resmi site aciliyor: " + $task.Label)',
    '      Start-Process $task.Url',
    '      return',
    '    }',
    '    & $logFn ("Kuruluyor: " + $task.Label)',
    '    $out = & winget install --id $task.Id --exact --silent --accept-package-agreements --accept-source-agreements 2>&1',
    '    if ($LASTEXITCODE -eq 0) {',
    '      & $logFn ("  [OK] Kuruldu: " + $task.Label)',
    '    } else {',
    '      & $logFn ("  [BILGI] Kontrol edin (zaten kurulu olabilir): " + $task.Label)',
    '    }',
    '    return',
    '  }',
    '  if ($kind -eq "url") {',
    '    & $logFn ("Resmi site aciliyor: " + $task.Label)',
    '    Start-Process $task.Url',
    '    return',
    '  }',
    '  if ($kind -eq "cmd") {',
    '    & $logFn ("Uygulaniyor: " + $task.Label)',
    '    try {',
    '      $code = Decode-Utf8B64 $task.Cmd',
    '      Invoke-Expression $code | Out-Null',
    '      & $logFn ("  [OK] Tamamlandi: " + $task.Label)',
    '    } catch {',
    '      & $logFn ("  [HATA] " + $task.Label + " - " + $_.Exception.Message)',
    '    }',
    '    return',
    '  }',
    '}',
    '',
    'function Get-SystemSummary {',
    '  $os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue',
    '  $cpu = Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1',
    '  $gpu = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Select-Object -First 1',
    '  $ram = if ($os) { [math]::Round($os.TotalVisibleMemorySize / 1MB, 1) } else { 0 }',
    '  $cpuText = if ($cpu) { $cpu.Name.Trim() } else { "Bilinmiyor" }',
    '  $gpuText = if ($gpu) { $gpu.Name.Trim() } else { "Bilinmiyor" }',
    '  $osText = if ($os) { $os.Caption } else { "Windows" }',
    '  return "$env:COMPUTERNAME  |  $osText  |  $cpuText  |  $ram GB RAM  |  $gpuText"',
    '}',
    '',
    '$summary = Get-SystemSummary',
    '$reportLines.Add("KURULUM PRO RAPORU - " + (Get-Date).ToString("yyyy-MM-dd HH:mm:ss"))',
    '$reportLines.Add($summary)',
    '$reportLines.Add("----------------------------------------------------------------")',
    '',
    '$guiStarted = $false',
    'try {',
    '  Add-Type -AssemblyName System.Windows.Forms',
    '  Add-Type -AssemblyName System.Drawing',
    '  [System.Windows.Forms.Application]::EnableVisualStyles()',
    '',
    '  $bgMain = [System.Drawing.Color]::FromArgb(10, 10, 12)',
    '  $bgCard = [System.Drawing.Color]::FromArgb(20, 20, 24)',
    '  $fgMain = [System.Drawing.Color]::FromArgb(245, 245, 247)',
    '  $fgMuted = [System.Drawing.Color]::FromArgb(161, 161, 166)',
    '  $accent = [System.Drawing.Color]::FromArgb(10, 132, 255)',
    '',
    '  $form = New-Object System.Windows.Forms.Form',
    '  $form.Text = "Kurulum Pro - PC Kurulum Sihirbazi"',
    '  $form.Size = New-Object System.Drawing.Size(760, 620)',
    '  $form.MinimumSize = New-Object System.Drawing.Size(640, 520)',
    '  $form.StartPosition = "CenterScreen"',
    '  $form.BackColor = $bgMain',
    '  $form.ForeColor = $fgMain',
    '  $form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)',
    '',
    '  $titleLbl = New-Object System.Windows.Forms.Label',
    '  $titleLbl.Text = "Kurulum Pro"',
    '  $titleLbl.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 18)',
    '  $titleLbl.ForeColor = $fgMain',
    '  $titleLbl.Location = New-Object System.Drawing.Point(24, 18)',
    '  $titleLbl.AutoSize = $true',
    '  $form.Controls.Add($titleLbl)',
    '',
    '  $subLbl = New-Object System.Windows.Forms.Label',
    '  $subLbl.Text = $summary',
    '  $subLbl.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)',
    '  $subLbl.ForeColor = $fgMuted',
    '  $subLbl.Location = New-Object System.Drawing.Point(26, 54)',
    '  $subLbl.Size = New-Object System.Drawing.Size(690, 22)',
    '  $form.Controls.Add($subLbl)',
    '',
    '  $listLbl = New-Object System.Windows.Forms.Label',
    '  $listLbl.Text = "Kurulacak ve uygulanacak islemler (istemediklerinizin isaretini kaldirin):"',
    '  $listLbl.ForeColor = $fgMuted',
    '  $listLbl.Location = New-Object System.Drawing.Point(26, 86)',
    '  $listLbl.AutoSize = $true',
    '  $form.Controls.Add($listLbl)',
    '',
    '  $checkedList = New-Object System.Windows.Forms.CheckedListBox',
    '  $checkedList.Location = New-Object System.Drawing.Point(26, 110)',
    '  $checkedList.Size = New-Object System.Drawing.Size(692, 220)',
    '  $checkedList.BackColor = $bgCard',
    '  $checkedList.ForeColor = $fgMain',
    '  $checkedList.BorderStyle = "FixedSingle"',
    '  $checkedList.CheckOnClick = $true',
    '  $checkedList.Anchor = "Top,Left,Right"',
    '  foreach ($t in $tasks) {',
    '    [void]$checkedList.Items.Add(($t.Label + "   -   " + $t.Detail), $true)',
    '  }',
    '  $form.Controls.Add($checkedList)',
    '',
    '  $progress = New-Object System.Windows.Forms.ProgressBar',
    '  $progress.Location = New-Object System.Drawing.Point(26, 344)',
    '  $progress.Size = New-Object System.Drawing.Size(692, 16)',
    '  $progress.Style = "Continuous"',
    '  $progress.Anchor = "Top,Left,Right"',
    '  $form.Controls.Add($progress)',
    '',
    '  $logBox = New-Object System.Windows.Forms.TextBox',
    '  $logBox.Multiline = $true',
    '  $logBox.ReadOnly = $true',
    '  $logBox.ScrollBars = "Vertical"',
    '  $logBox.BackColor = [System.Drawing.Color]::FromArgb(6, 6, 8)',
    '  $logBox.ForeColor = [System.Drawing.Color]::FromArgb(209, 209, 214)',
    '  $logBox.Font = New-Object System.Drawing.Font("Consolas", 9)',
    '  $logBox.BorderStyle = "FixedSingle"',
    '  $logBox.Location = New-Object System.Drawing.Point(26, 372)',
    '  $logBox.Size = New-Object System.Drawing.Size(692, 140)',
    '  $logBox.Anchor = "Top,Bottom,Left,Right"',
    '  $logBox.Text = "Hazir. Kurulumu baslatmak icin asagidaki butona tiklayin.`r`n"',
    '  $form.Controls.Add($logBox)',
    '',
    '  $btnStart = New-Object System.Windows.Forms.Button',
    '  $btnStart.Text = "Kurulumu Baslat"',
    '  $btnStart.BackColor = $accent',
    '  $btnStart.ForeColor = [System.Drawing.Color]::White',
    '  $btnStart.FlatStyle = "Flat"',
    '  $btnStart.FlatAppearance.BorderSize = 0',
    '  $btnStart.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 10)',
    '  $btnStart.Size = New-Object System.Drawing.Size(180, 38)',
    '  $btnStart.Location = New-Object System.Drawing.Point(538, 526)',
    '  $btnStart.Anchor = "Bottom,Right"',
    '  $form.Controls.Add($btnStart)',
    '',
    '  $btnClose = New-Object System.Windows.Forms.Button',
    '  $btnClose.Text = "Kapat"',
    '  $btnClose.BackColor = $bgCard',
    '  $btnClose.ForeColor = $fgMain',
    '  $btnClose.FlatStyle = "Flat"',
    '  $btnClose.FlatAppearance.BorderSize = 0',
    '  $btnClose.Size = New-Object System.Drawing.Size(100, 38)',
    '  $btnClose.Location = New-Object System.Drawing.Point(426, 526)',
    '  $btnClose.Anchor = "Bottom,Right"',
    '  $btnClose.Add_Click({ $form.Close() })',
    '  $form.Controls.Add($btnClose)',
    '',
    '  $btnToggle = New-Object System.Windows.Forms.Button',
    '  $btnToggle.Text = "Tumunu Sec / Kaldir"',
    '  $btnToggle.BackColor = $bgCard',
    '  $btnToggle.ForeColor = $fgMuted',
    '  $btnToggle.FlatStyle = "Flat"',
    '  $btnToggle.FlatAppearance.BorderSize = 0',
    '  $btnToggle.Size = New-Object System.Drawing.Size(160, 38)',
    '  $btnToggle.Location = New-Object System.Drawing.Point(26, 526)',
    '  $btnToggle.Anchor = "Bottom,Left"',
    '  $btnToggle.Add_Click({',
    '    $allChecked = $true',
    '    for ($i = 0; $i -lt $checkedList.Items.Count; $i++) {',
    '      if (-not $checkedList.GetItemChecked($i)) { $allChecked = $false; break }',
    '    }',
    '    for ($i = 0; $i -lt $checkedList.Items.Count; $i++) {',
    '      $checkedList.SetItemChecked($i, -not $allChecked)',
    '    }',
    '  })',
    '  $form.Controls.Add($btnToggle)',
    '',
    '  $appendLog = {',
    '    param([string]$msg)',
    '    $ts = (Get-Date).ToString("HH:mm:ss")',
    '    $line = "[$ts] $msg"',
    '    $reportLines.Add($line)',
    '    $logBox.AppendText($line + "`r`n")',
    '    [System.Windows.Forms.Application]::DoEvents()',
    '  }',
    '',
    '  $btnStart.Add_Click({',
    '    $selected = @()',
    '    for ($i = 0; $i -lt $checkedList.Items.Count; $i++) {',
    '      if ($checkedList.GetItemChecked($i)) { $selected += $tasks[$i] }',
    '    }',
    '    if ($selected.Count -eq 0) {',
    '      & $appendLog "Lutfen en az bir islem secin."',
    '      return',
    '    }',
    '    $btnStart.Enabled = $false',
    '    $btnToggle.Enabled = $false',
    '    $progress.Maximum = $selected.Count',
    '    $progress.Value = 0',
    '    $logBox.Clear()',
    '    & $appendLog ("Kurulum basladi (" + $selected.Count + " adim)...")',
    '    foreach ($t in $selected) {',
    '      Invoke-SetupTask $t $appendLog',
    '      if ($progress.Value -lt $progress.Maximum) { $progress.Value += 1 }',
    '      [System.Windows.Forms.Application]::DoEvents()',
    '    }',
    '    $reportLines | Out-File -FilePath $reportPath -Encoding UTF8',
    '    & $appendLog ("Tamamlandi! Rapor masaustune kaydedildi: " + $reportPath)',
    '    $btnStart.Text = "Tamamlandi"',
    '    $btnToggle.Enabled = $true',
    '    [System.Windows.Forms.MessageBox]::Show("Secili islemler tamamlandi.`nRapor: $reportPath", "Kurulum Pro", "OK", "Information") | Out-Null',
    '  })',
    '',
    '  $guiStarted = $true',
    '  [void]$form.ShowDialog()',
    '} catch {',
    '  if (-not $guiStarted) {',
    '    Write-Host "Grafik arayuz acilamadi, konsol moduna geciliyor..." -ForegroundColor Yellow',
    '    Write-Host $summary -ForegroundColor Gray',
    '    Write-Host ""',
    '    $ans = Read-Host "Secili islemleri baslatmak icin E yazip Enter tusuna basin"',
    '    if ($ans -in @("E", "e", "Y", "y", "EVET", "evet")) {',
    '      $consoleLog = { param([string]$m); Write-Host $m; $reportLines.Add($m) }',
    '      foreach ($t in $tasks) { Invoke-SetupTask $t $consoleLog }',
    '      $reportLines | Out-File -FilePath $reportPath -Encoding UTF8',
    '      Write-Host ("Tamamlandi! Rapor: " + $reportPath) -ForegroundColor Green',
    '    }',
    '    Read-Host "Cikmak icin Enter tusuna basin"',
    '  }',
    '}',
  ].join('\r\n');
}

/**
 * Generates a single self-contained Windows .bat setup file with NO external files required.
 * Double-clicking it requests Admin (UAC), extracts the embedded PowerShell GUI setup wizard
 * into %TEMP%, unblocks it, runs it, and pauses on any error.
 */
export function buildStandaloneSetupBat(params: {
  items: CatalogItem[];
  tweaks: OptimizationTweak[];
  dnsPreset: DnsPreset | null;
  openManualDrivers: boolean;
  createRestorePoint: boolean;
}): string {
  const wizardPs1 =
    UTF8_BOM +
    buildFullSetupWizardPs1(params.items, params.tweaks, {
      openManualDrivers: params.openManualDrivers,
      dnsPreset: params.dnsPreset,
      createRestorePoint: params.createRestorePoint,
    });

  const payloadB64 = encodeUtf8Base64(wizardPs1);
  // Wrap Base64 safely into 72-character lines for Windows CMD & certutil
  const wrappedLines: string[] = [];
  for (let i = 0; i < payloadB64.length; i += 72) {
    wrappedLines.push(payloadB64.slice(i, i + 72));
  }

  const wingetItems = params.items.filter((i) => Boolean(safeWingetId(i.wingetId)));
  const manualItems = params.openManualDrivers
    ? params.items.filter((i) => !safeWingetId(i.wingetId))
    : [];

  return [
    '@echo off',
    'title Kurulum Pro - Windows PC Setup',
    'set "SELF=%~f0"',
    ...buildFindPowerShellLines(),
    '',
    'rem 1. Yonetici yetkisi kontrolu',
    '"%NET_EXE%" session >nul 2>&1',
    'if %errorLevel% equ 0 goto ADMIN_OK',
    'if not defined PS_EXE goto NEED_ADMIN',
    'echo Yonetici izni isteniyor...',
    '"%PS_EXE%" -NoProfile -Command "Start-Process -FilePath $env:SELF -Verb RunAs"',
    'if %errorLevel% equ 0 exit /b 0',
    '',
    ':NEED_ADMIN',
    'echo.',
    'echo Lutfen bu dosyaya sag tiklayip Yonetici olarak calistir secin.',
    'pause',
    'exit /b 1',
    '',
    ':ADMIN_OK',
    'if defined PS_EXE goto RUN_GUI',
    '',
    'echo.',
    'echo BILGI: Bu Windows kurulumunda PowerShell bulunamadi.',
    'echo Dogrudan Winget ve resmi site kurulumu baslatiliyor...',
    'echo.',
    ...wingetItems.flatMap((item) => {
      const wgId = safeWingetId(item.wingetId);
      if (!wgId) return [];
      return [
        `echo Kuruluyor: ${safeCmdText(item.name)}`,
        `"%WINGET_EXE%" install --id "${wgId}" --exact --silent --accept-package-agreements --accept-source-agreements`,
      ];
    }),
    ...manualItems.flatMap((item) => {
      const url = safeScriptUrl(item.officialUrl);
      if (!url) return [];
      return [
        `echo Resmi site aciliyor: ${safeCmdText(item.name)}`,
        `start "" "${safeCmdText(url)}"`,
      ];
    }),
    'echo.',
    'echo Islem tamamlandi. DNS ve optimizasyon adimlari icin PowerShell gereklidir.',
    'pause',
    'exit /b 0',
    '',
    ':RUN_GUI',
    'echo Kurulum Pro penceresi hazirlaniyor, lutfen bekleyin...',
    'set "B64FILE=%TEMP%\\KurulumPro-Setup.b64"',
    'set "PS1FILE=%TEMP%\\KurulumPro-Setup.ps1"',
    'if exist "%B64FILE%" del /f /q "%B64FILE%" >nul 2>&1',
    'if exist "%PS1FILE%" del /f /q "%PS1FILE%" >nul 2>&1',
    '',
    '(',
    ...wrappedLines.map((line) => `echo ${line}`),
    ') > "%B64FILE%"',
    '',
    '"%CERTUTIL_EXE%" -decode "%B64FILE%" "%PS1FILE%" >nul 2>&1',
    'if exist "%PS1FILE%" goto EXEC_PS1',
    'echo.',
    'echo HATA: Kurulum dosyasi olusturulamadi.',
    'pause',
    'exit /b 1',
    '',
    ':EXEC_PS1',
    '"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "Unblock-File -Path $env:PS1FILE -ErrorAction SilentlyContinue"',
    '"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -STA -File "%PS1FILE%"',
    'set "EXITCODE=%errorLevel%"',
    'if exist "%B64FILE%" del /f /q "%B64FILE%" >nul 2>&1',
    'if exist "%PS1FILE%" del /f /q "%PS1FILE%" >nul 2>&1',
    'if %EXITCODE% equ 0 exit /b 0',
    'echo.',
    'echo Kurulum sirasinda bir hata olustu. Hata kodu: %EXITCODE%',
    'pause',
    'exit /b %EXITCODE%',
  ].join('\r\n');
}

export function buildSetupLauncherBat(): string {
  return [
    '@echo off',
    'title Kurulum Pro - Yonetici Baslatici',
    'set "SELF=%~f0"',
    ...buildFindPowerShellLines(),
    '',
    '"%NET_EXE%" session >nul 2>&1',
    'if %errorLevel% equ 0 goto ADMIN_OK',
    'if not defined PS_EXE goto NEED_ADMIN',
    'echo Yonetici yetkisi isteniyor...',
    '"%PS_EXE%" -NoProfile -Command "Start-Process -FilePath $env:SELF -Verb RunAs"',
    'if %errorLevel% equ 0 exit /b 0',
    '',
    ':NEED_ADMIN',
    'echo.',
    'echo Lutfen sag tiklayip Yonetici olarak calistir secin.',
    'pause',
    'exit /b 1',
    '',
    ':ADMIN_OK',
    'if defined PS_EXE goto CHECK_PS1',
    'echo.',
    'echo HATA: Windows PowerShell bulunamadi.',
    'echo Bunun yerine KurulumPro-Setup.bat dosyasini calistirin.',
    'echo.',
    'pause',
    'exit /b 1',
    '',
    ':CHECK_PS1',
    'cd /d "%~dp0"',
    'set "PS1TARGET=%~dp0KurulumPro-Kurulum.ps1"',
    'if exist "%PS1TARGET%" goto RUN_PS1',
    'echo.',
    'echo HATA: KurulumPro-Kurulum.ps1 bulunamadi.',
    'echo ZIP dosyasinin icinden dogrudan calistirmayin.',
    'echo Once sag tiklayip Tumunu Ayikla diyerek klasore cikarin.',
    'echo.',
    'pause',
    'exit /b 1',
    '',
    ':RUN_PS1',
    '"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "Unblock-File -Path $env:PS1TARGET -ErrorAction SilentlyContinue"',
    '"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -STA -File "%PS1TARGET%"',
    'set "EXITCODE=%errorLevel%"',
    'if %EXITCODE% equ 0 exit /b 0',
    'echo.',
    'echo Kurulum sirasinda bir hata olustu. Hata kodu: %EXITCODE%',
    'pause',
    'exit /b %EXITCODE%',
  ].join('\r\n');
}

export function buildDesktopAppLauncherBat(appUrl: string): string {
  const safeUrl = appUrl.trim() || 'https://localhost:3000';
  return [
    '@echo off',
    'title Kurulum Pro Masaustu',
    'where msedge >nul 2>&1',
    'if %errorLevel% equ 0 (',
    `  start "" msedge --app="${safeUrl}"`,
    '  exit /b',
    ')',
    'if exist "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" (',
    `  start "" "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" --app="${safeUrl}"`,
    '  exit /b',
    ')',
    'if exist "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" (',
    `  start "" "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --app="${safeUrl}"`,
    '  exit /b',
    ')',
    `start "" "${safeUrl}"`,
  ].join('\r\n');
}

export function buildReadmeTxt(itemCount: number, tweakCount: number, dnsName?: string | null): string {
  return [
    'KURULUM PRO — WINDOWS PC KURULUM PAKETİ',
    '========================================',
    '',
    `Paket Özeti: ${itemCount} uygulama/sürücü, ${tweakCount} optimizasyon ayarı${dnsName ? `, DNS: ${dnsName}` : ''}`,
    '',
    'EN KOLAY KULLANIM (TEK DOSYA)',
    '-----------------------------',
    '1. ZIP arşivini klasöre çıkarın (önemli!).',
    '2. "KurulumPro-Setup.bat" dosyasına çift tıklayın (veya sağ tık > Yönetici olarak çalıştır).',
    '3. Windows UAC sorusuna "Evet" deyin.',
    '4. Açılan siyah pencereli grafik kurulum sihirbazından "Kurulumu Başlat" butonuna tıklayın.',
    '',
    'Not: Windows Defender SmartScreen uyarısı çıkarsa "Ek bilgi > Yine de çalıştır" seçeneğini kullanın.',
    'Bunun nedeni dosyanın imzasız açık bir kurulum betiği (.bat) olmasıdır.',
    '',
    'DİĞER DOSYALAR',
    '--------------',
    '- 1-Yonetici-Olarak-Baslat.bat : KurulumPro-Kurulum.ps1 dosyasını yönetici olarak açar.',
    '- KurulumPro-Kurulum.ps1       : Açık kaynaklı PowerShell GUI sihirbazı (inceleyebilirsiniz).',
    '- KurulumPro-Masaustu.bat      : Web arayüzünü uygulama penceresi olarak açar.',
    '- kurulum-pro-yedek.json       : Özel liste, profil ve kontrol listesi yedeğiniz.',
  ].join('\r\n');
}

export function downloadStandaloneSetupBat(params: {
  items: CatalogItem[];
  tweaks: OptimizationTweak[];
  dnsPreset: DnsPreset | null;
  openManualDrivers: boolean;
  createRestorePoint: boolean;
}): void {
  const bat = buildStandaloneSetupBat(params);
  triggerFileDownload('KurulumPro-Setup.bat', bat, 'application/octet-stream');
}

export function downloadPcSetupZip(params: {
  items: CatalogItem[];
  tweaks: OptimizationTweak[];
  dnsPreset: DnsPreset | null;
  openManualDrivers: boolean;
  createRestorePoint: boolean;
  backupJson: string;
  appUrl: string;
}): void {
  const wizardPs1 =
    UTF8_BOM +
    buildFullSetupWizardPs1(params.items, params.tweaks, {
      openManualDrivers: params.openManualDrivers,
      dnsPreset: params.dnsPreset,
      createRestorePoint: params.createRestorePoint,
    });
  const standaloneBat = buildStandaloneSetupBat(params);

  const zipBlob = createZipBlob([
    { name: 'KurulumPro-Setup.bat', content: standaloneBat },
    { name: '1-Yonetici-Olarak-Baslat.bat', content: buildSetupLauncherBat() },
    { name: 'KurulumPro-Kurulum.ps1', content: wizardPs1 },
    { name: 'KurulumPro-Masaustu.bat', content: buildDesktopAppLauncherBat(params.appUrl) },
    { name: 'kurulum-pro-yedek.json', content: params.backupJson },
    {
      name: 'OKU-BENI.txt',
      content:
        UTF8_BOM +
        buildReadmeTxt(params.items.length, params.tweaks.length, params.dnsPreset?.name),
    },
  ]);

  const url = URL.createObjectURL(zipBlob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'KurulumPro-PC-Setup.zip';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
) {
  const payload =
    filename.endsWith('.ps1') && !content.startsWith(UTF8_BOM) ? UTF8_BOM + content : content;
  const blob = new Blob([payload], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
