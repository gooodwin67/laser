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
function Send-Response($stream, $status, $type, [byte[]]$body, [bool]$head = $false) {
    $header = "HTTP/1.1 $status`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
    $bytes = [Text.Encoding]::ASCII.GetBytes($header)
    $stream.Write($bytes, 0, $bytes.Length)
    if (!$head) { $stream.Write($body, 0, $body.Length) }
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
