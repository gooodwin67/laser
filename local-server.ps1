$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($PSScriptRoot)
$origin = 'http://127.0.0.1:8088'
$edge = @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) |
    Where-Object { $_ } |
    ForEach-Object { Join-Path $_ 'Microsoft\Edge\Application\msedge.exe' } |
    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$edge) { throw 'Microsoft Edge was not found.' }

$mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.css' = 'text/css; charset=utf-8'
    '.js' = 'text/javascript; charset=utf-8'
    '.glb' = 'model/gltf-binary'
    '.mp3' = 'audio/mpeg'
    '.png' = 'image/png'
    '.jpg' = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.webp' = 'image/webp'
    '.svg' = 'image/svg+xml'
}
function Send-Response($stream, $status, $type, [byte[]]$body, [bool]$head = $false, [bool]$noStore = $false) {
    $cache = if ($noStore) { "Cache-Control: no-store`r`n" } else { '' }
    $header = "HTTP/1.1 $status`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n${cache}`r`n"
    $bytes = [Text.Encoding]::ASCII.GetBytes($header)
    $stream.Write($bytes, 0, $bytes.Length)
    if (!$head) { $stream.Write($body, 0, $body.Length) }
}

# Settings are stored in one local file beside the launcher.
$settingsFile = Join-Path $root 'laser-settings.json'
$settingsLimit = 262144
$utf8 = New-Object Text.UTF8Encoding($false, $true)
function Send-SettingsJson($stream, $status, $value) {
    $payload = $value | ConvertTo-Json -Compress -Depth 16
    Send-Response $stream $status 'application/json; charset=utf-8' ($utf8.GetBytes($payload)) $false $true
}
function Test-SettingsJson($value) {
    return ($value -is [PSCustomObject] -and
        $value.format -ceq 'laser-lab-settings-v1' -and
        $value.config -is [PSCustomObject])
}
function Invoke-SettingsRequest($stream, $reader, $method, $headers) {
    if ($headers['X-LaserLab-Settings'] -ne '1' -or
        ($headers.Origin -and $headers.Origin -ne $origin) -or
        ($method -eq 'POST' -and $headers.Origin -ne $origin)) {
        Send-SettingsJson $stream '403 Forbidden' @{ error = 'settings-local-only' }
        return
    }

    if ($method -eq 'GET') {
        if (!(Test-Path -LiteralPath $settingsFile -PathType Leaf)) {
            if (Test-Path -LiteralPath $settingsFile) {
                Send-SettingsJson $stream '500 Internal Server Error' @{ error = 'settings-invalid' }
            } else {
                Send-SettingsJson $stream '404 Not Found' @{ error = 'settings-missing' }
            }
            return
        }
        try {
            if ((Get-Item -LiteralPath $settingsFile).Length -gt $settingsLimit) { throw 'Settings file too large' }
            $jsonText = [IO.File]::ReadAllText($settingsFile, $utf8)
            if (!$jsonText.TrimStart().StartsWith('{') -or !(Test-SettingsJson (ConvertFrom-Json -InputObject $jsonText))) {
                throw 'Settings format does not match'
            }
        } catch {
            Send-SettingsJson $stream '500 Internal Server Error' @{ error = 'settings-invalid' }
            return
        }
        Send-Response $stream '200 OK' 'application/json; charset=utf-8' ($utf8.GetBytes($jsonText)) $false $true
        return
    }
    if ($method -ne 'POST') {
        Send-SettingsJson $stream '405 Method Not Allowed' @{ error = 'settings-method' }
        return
    }

    $length = 0
    if ($headers['Transfer-Encoding'] -or ($headers['Content-Type'] -split ';', 2)[0] -ne 'application/json' -or
        (-not [int]::TryParse($headers['Content-Length'], [ref]$length)) -or $length -le 0 -or $length -gt $settingsLimit) {
        Send-SettingsJson $stream '400 Bad Request' @{ error = 'settings-invalid-request' }
        return
    }
    try {
        # The client escapes non-ASCII JSON before sending it. Read through the SAME
        # StreamReader that read the headers, to include any bytes already buffered.
        $chars = New-Object char[] $length
        if ($reader.ReadBlock($chars, 0, $length) -ne $length) { throw 'Incomplete settings body' }
        $jsonText = (-join $chars).Trim()
        if ($jsonText -match '[^\u0020-\u007e]' -or !$jsonText.StartsWith('{')) { throw 'Settings body must be ASCII JSON' }
        $data = ConvertFrom-Json -InputObject $jsonText
        if (!(Test-SettingsJson $data)) { throw 'Settings format does not match' }
        $output = $data | ConvertTo-Json -Depth 16
        if ($utf8.GetByteCount($output) -gt $settingsLimit) {
            $output = $data | ConvertTo-Json -Depth 16 -Compress
        }
        if ($utf8.GetByteCount($output) -gt $settingsLimit) { throw 'Settings file too large' }
    } catch {
        Send-SettingsJson $stream '400 Bad Request' @{ error = 'settings-invalid' }
        return
    }

    $pending = Join-Path $root ('.laser-settings.' + [Guid]::NewGuid().ToString('N') + '.tmp')
    $backup = $pending + '.bak'
    $saved = $false
    try {
        [IO.File]::WriteAllText($pending, $output, $utf8)
        if ([IO.File]::Exists($settingsFile)) {
            [IO.File]::Replace($pending, $settingsFile, $backup)
        } else {
            [IO.File]::Move($pending, $settingsFile)
        }
        $saved = $true
    } catch {
        Write-Warning $_.Exception.Message
        Send-SettingsJson $stream '500 Internal Server Error' @{ error = 'settings-write' }
        return
    } finally {
        Remove-Item -LiteralPath $pending -ErrorAction SilentlyContinue
        if ($saved) { Remove-Item -LiteralPath $backup -ErrorAction SilentlyContinue }
    }
    Send-SettingsJson $stream '200 OK' @{ saved = $true }
}

# Same-origin, loopback-only survival results. Never serves the storage file.
$boardFile = Join-Path $root 'field-race-leaderboard.json'
function Get-FieldBoard {
    if (!(Test-Path -LiteralPath $boardFile)) { return }
    $saved = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($boardFile, $utf8))
    if ($saved.format -cne 'field-race-survival-v1' -or $saved.entries -isnot [Array]) { throw 'Invalid survival leaderboard file' }
    foreach ($row in $saved.entries) {
        if ($row.id -isnot [string] -or $row.id -cnotmatch '^[0-9a-f]{32}$' -or
            ($row.ms -isnot [int] -and $row.ms -isnot [long]) -or $row.order -lt 1 -or $row.callsign -isnot [string]) {
            throw 'Invalid survival leaderboard entry'
        }
        $row
    }
}
function Save-FieldBoard([object[]]$rows) {
    $payload = @{ format = 'field-race-survival-v1'; entries = @($rows) } | ConvertTo-Json -Depth 6 -Compress
    $pending = Join-Path $root ('.field-leaderboard.' + [Guid]::NewGuid().ToString('N') + '.tmp')
    $backup = $pending + '.bak'
    $saved = $false
    try {
        [IO.File]::WriteAllText($pending, $payload, $utf8)
        if ([IO.File]::Exists($boardFile)) { [IO.File]::Replace($pending, $boardFile, $backup) }
        else { [IO.File]::Move($pending, $boardFile) }
        $saved = $true
    } finally {
        Remove-Item -LiteralPath $pending -ErrorAction SilentlyContinue
        if ($saved) { Remove-Item -LiteralPath $backup -ErrorAction SilentlyContinue }
    }
}
function Invoke-FieldBoardRequest($stream, $reader, $method, $headers) {
    if ($headers['X-Field-Race-Leaderboard'] -ne '1' -or
        ($headers.Origin -and $headers.Origin -ne $origin) -or
        ($method -eq 'POST' -and $headers.Origin -ne $origin)) {
        Send-SettingsJson $stream '403 Forbidden' @{ error = 'local-only' }
        return
    }
    $data = $null
    if ($method -eq 'POST') {
        $length = 0
        try {
            if ($headers['Transfer-Encoding'] -or ($headers['Content-Type'] -split ';', 2)[0] -ne 'application/json' -or
                (-not [int]::TryParse($headers['Content-Length'], [ref]$length)) -or $length -le 0 -or $length -gt 2048) {
                throw 'Invalid request size or type'
            }
            $chars = New-Object char[] $length
            if ($reader.ReadBlock($chars, 0, $length) -ne $length) { throw 'Incomplete request' }
            $body = (-join $chars).Trim()
            if ($body -match '[^\u0020-\u007e]' -or !$body.StartsWith('{')) { throw 'Expected ASCII JSON' }
            $data = ConvertFrom-Json -InputObject $body
            if ($data -isnot [PSCustomObject] -or $data.id -isnot [string] -or $data.id -cnotmatch '^[0-9a-f]{32}$') { throw 'Invalid id' }
            if ($data.action -ceq 'finish') {
                if (($data.ms -isnot [int] -and $data.ms -isnot [long]) -or $data.ms -lt 1 -or $data.ms -gt 604800000) { throw 'Invalid time' }
            } elseif ($data.action -ceq 'callsign') {
                if ($data.callsign -isnot [string]) { throw 'Invalid callsign' }
                $data.callsign = ($data.callsign.Trim() -replace ' +', ' ')
                if ($data.callsign -cnotmatch '^[\p{L}\p{Nd}][\p{L}\p{Nd} ._-]{1,19}$') { throw 'Invalid callsign' }
            } else { throw 'Invalid action' }
        } catch {
            Send-SettingsJson $stream '400 Bad Request' @{ error = 'invalid-result' }
            return
        }
    } elseif ($method -ne 'GET') {
        Send-SettingsJson $stream '405 Method Not Allowed' @{ error = 'method' }
        return
    }
    try {
        $rows = @(Get-FieldBoard)
        $entry = $null
        if ($data) {
            $entry = $rows | Where-Object { $_.id -ceq $data.id } | Select-Object -First 1
            if ($data.action -ceq 'finish' -and !$entry) {
                $entry = [PSCustomObject]@{ id = $data.id; ms = [long]$data.ms; order = [long]($rows.Count + 1); callsign = '' }
                $rows += $entry
                Save-FieldBoard $rows
            }
        }
        $sorted = @($rows | Sort-Object -Property @{Expression='ms';Descending=$true}, @{Expression='order';Descending=$false})
        $place = $null
        if ($entry) {
            for ($i=0; $i -lt $sorted.Count; $i++) {
                if ($sorted[$i].id -ceq $entry.id) { $place = $i + 1; break }
            }
        }
        if ($data -and $data.action -ceq 'callsign') {
            if (!$place -or $place -gt 10) {
                Send-SettingsJson $stream '409 Conflict' @{ error = 'not-in-top-10'; rank = $place }
                return
            }
            if ($entry.callsign -ceq '') {
                $entry.callsign = $data.callsign
                Save-FieldBoard $rows
            }
        }
        $top = @($sorted | Select-Object -First 10 | ForEach-Object { @{ ms = $_.ms; callsign = $_.callsign } })
        Send-SettingsJson $stream '200 OK' @{ top = $top; rank = $place; callsign = $entry.callsign; total = $rows.Count }
    } catch {
        Write-Warning $_.Exception.Message
        Send-SettingsJson $stream '500 Internal Server Error' @{ error = 'leaderboard-file' }
    }
}

$listener = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 8088
$listener.Start()
$expanded = $false
try {
    $profile = Join-Path $env:LOCALAPPDATA 'LaserLabEdge'
    Start-Process -FilePath $edge -ArgumentList @(
        ('--user-data-dir="' + $profile + '"'), '--no-first-run', '--new-window', "$origin/web-detector/?local=1"
    )
    Write-Host "Laser Lab: $origin/web-detector/"
    Write-Host 'Keep this window open while using Laser Lab. Press Ctrl+C to stop.'
    # Edge can hand the new window off to an existing process and exit immediately.
    while ($true) {
        if (!$listener.Pending()) { Start-Sleep -Milliseconds 25; continue }
        $client = $listener.AcceptTcpClient()
        try {
            $client.ReceiveTimeout = 1500
            $client.SendTimeout = 3000
            $stream = $client.GetStream()
            $reader = New-Object IO.StreamReader $stream
            $request = $reader.ReadLine() -split ' ', 3
            $headers = @{}
            for ($i = 0; $i -lt 64; $i++) {
                $line = $reader.ReadLine()
                if (!$line) { break }
                $pair = $line -split ':', 2
                if ($pair.Count -eq 2) { $headers[$pair[0]] = $pair[1].Trim() }
            }
            if ($request.Count -ne 3 -or $headers.Host -ne '127.0.0.1:8088') {
                Send-Response $stream '403 Forbidden' 'text/plain' @()
                continue
            }
            $path = [Uri]::UnescapeDataString(($request[1] -split '\?', 2)[0])
            if ($path -eq '/local/settings') {
                Invoke-SettingsRequest $stream $reader $request[0] $headers
                continue
            }
            if ($path -eq '/local/field-race-leaderboard') {
                Invoke-FieldBoardRequest $stream $reader $request[0] $headers
                continue
            }
            if ($path -eq '/local/fullscreen') {
                if ($request[0] -ne 'POST' -or $headers.Origin -ne $origin) {
                    Send-Response $stream '403 Forbidden' 'text/plain' @()
                    continue
                }
                & (Join-Path $root 'fullscreen-local.ps1') $profile
                $expanded = !$expanded
                $reply = [Text.Encoding]::UTF8.GetBytes((@{ expanded = $expanded } | ConvertTo-Json -Compress))
                Send-Response $stream '200 OK' 'application/json' $reply
                continue
            }
            if ($request[0] -notin 'GET', 'HEAD') {
                Send-Response $stream '405 Method Not Allowed' 'text/plain' @()
                continue
            }
            if ($path.EndsWith('/')) { $path += 'index.html' }
            $file = [IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
            $type = $mime[[IO.Path]::GetExtension($file)]
            if (!$file.StartsWith("$root\", [StringComparison]::OrdinalIgnoreCase) -or !$type -or !(Test-Path -LiteralPath $file -PathType Leaf)) {
                Send-Response $stream '404 Not Found' 'text/plain' @()
                continue
            }
            Send-Response $stream '200 OK' $type ([IO.File]::ReadAllBytes($file)) ($request[0] -eq 'HEAD')
        } catch {
            Write-Warning $_.Exception.Message
            $body = [Text.Encoding]::UTF8.GetBytes('Laser Lab could not serve this request. See the local server window.')
            try { Send-Response $stream '503 Service Unavailable' 'text/plain; charset=utf-8' $body } catch {}
        } finally {
            $client.Dispose()
        }
    }
} finally {
    $listener.Stop()
}
