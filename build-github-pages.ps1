$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PublicDir = Join-Path $RootDir "public"
$SharedDir = Join-Path $RootDir "shared"
$DocsDir = Join-Path $RootDir "docs"
$DocsSharedDir = Join-Path $DocsDir "shared"

if (Test-Path $DocsDir) {
  Remove-Item -Recurse -Force $DocsDir
}
New-Item -ItemType Directory -Force -Path $DocsSharedDir | Out-Null

# Copy public & shared files into docs/
Copy-Item -Path (Join-Path $PublicDir "*") -Destination $DocsDir -Recurse -Force
Copy-Item -Path (Join-Path $SharedDir "*") -Destination $DocsSharedDir -Recurse -Force

# Convert root-absolute URLs to relative paths so GitHub Pages subpath (/repo-name/) works 100%
$indexPath = Join-Path $DocsDir "index.html"
$indexContent = Get-Content -Raw -Encoding UTF8 $indexPath
$indexContent = $indexContent.Replace('href="/style.css"', 'href="./style.css"').Replace('src="/client.js"', 'src="./client.js"')
[System.IO.File]::WriteAllText($indexPath, $indexContent, [System.Text.UTF8Encoding]::new($false))

$clientPath = Join-Path $DocsDir "client.js"
$clientContent = Get-Content -Raw -Encoding UTF8 $clientPath
$clientContent = $clientContent.Replace("from '/shared/constants.js'", "from './shared/constants.js'")
$clientContent = $clientContent.Replace("from '/shared/engine.js'", "from './shared/engine.js'")
$clientContent = $clientContent.Replace("from '/renderer.js'", "from './renderer.js'")
$clientContent = $clientContent.Replace("from '/audio.js'", "from './audio.js'")
$clientContent = $clientContent.Replace("from '/account.js'", "from './account.js'")
[System.IO.File]::WriteAllText($clientPath, $clientContent, [System.Text.UTF8Encoding]::new($false))

$accountPath = Join-Path $DocsDir "account.js"
if (Test-Path $accountPath) {
  $accountContent = Get-Content -Raw -Encoding UTF8 $accountPath
  $accountContent = $accountContent.Replace("from '/shared/constants.js'", "from './shared/constants.js'")
  [System.IO.File]::WriteAllText($accountPath, $accountContent, [System.Text.UTF8Encoding]::new($false))
}

$rendererPath = Join-Path $DocsDir "renderer.js"
$rendererContent = Get-Content -Raw -Encoding UTF8 $rendererPath
$rendererContent = $rendererContent.Replace("from '/shared/constants.js'", "from './shared/constants.js'")
[System.IO.File]::WriteAllText($rendererPath, $rendererContent, [System.Text.UTF8Encoding]::new($false))

# Add .nojekyll so GitHub Pages serves static JS modules cleanly
[System.IO.File]::WriteAllText((Join-Path $DocsDir ".nojekyll"), "", [System.Text.UTF8Encoding]::new($false))

Write-Host "GitHub Pages /docs klasoru basariyla olusturuldu!" -ForegroundColor Green
