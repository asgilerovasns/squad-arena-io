param(
  [int]$Port = 3000
)

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PublicDir = Join-Path $RootDir "public"
$SharedDir = Join-Path $RootDir "shared"

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".png"  = "image/png"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "SQUAD.IO Web Sunucusu calisiyor: $prefix" -ForegroundColor Green
Write-Host "Durdurmak icin Ctrl+C tuslarina basin." -ForegroundColor Yellow

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $req = $context.Request
    $res = $context.Response

    $urlPath = $req.Url.AbsolutePath
    if ($urlPath.StartsWith("/shared/")) {
      $rel = $urlPath.Substring(8).Replace("/", "\")
      $filePath = Join-Path $SharedDir $rel
      $allowedRoot = $SharedDir
    } else {
      $rel = if ($urlPath -eq "/") { "index.html" } else { $urlPath.TrimStart("/").Replace("/", "\") }
      $filePath = Join-Path $PublicDir $rel
      $allowedRoot = $PublicDir
    }

    $fullPath = [System.IO.Path]::GetFullPath($filePath)
    if (-not $fullPath.StartsWith($allowedRoot) -or -not (Test-Path $fullPath -PathType Leaf)) {
      $res.StatusCode = 404
      $bytes = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      $res.OutputStream.Close()
      continue
    }

    $ext = [System.IO.Path]::GetExtension($fullPath).ToLower()
    $res.ContentType = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { "application/octet-stream" }
    $res.AddHeader("Cache-Control", "no-store")
    $bytes = [System.IO.File]::ReadAllBytes($fullPath)
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.OutputStream.Close()
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
