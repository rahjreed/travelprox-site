$source = Get-Content -LiteralPath public/dashboard-preview/business/website/background.js -Raw
$themes = [regex]::Match($source, 'const themes=(\{.*?\});const valid').Groups[1].Value | ConvertFrom-Json
$jobs = foreach ($property in $themes.PSObject.Properties) {
  foreach ($kind in @('photo','support')) {
    [pscustomobject]@{ Id=$property.Name; Name=$property.Value.name; Kind=$kind; Url=('https://images.unsplash.com/photo-' + $property.Value.$kind + '?auto=format&fit=crop&w=160&q=30') }
  }
}
$results = $jobs | ForEach-Object -Parallel {
  $row = $_
  try {
    $response = Invoke-WebRequest -Uri $row.Url -TimeoutSec 20 -SkipHttpErrorCheck
    $type = $response.Headers['Content-Type'] -join ','
    [pscustomobject]@{ Id=$row.Id; Name=$row.Name; Kind=$row.Kind; Url=$row.Url; Status=$response.StatusCode; ContentType=$type; Bytes=$response.Content.Length; Passed=($response.StatusCode -eq 200 -and $type.StartsWith('image/') -and $response.Content.Length -gt 100) }
  } catch { [pscustomobject]@{ Id=$row.Id; Name=$row.Name; Kind=$row.Kind; Url=$row.Url; Passed=$false; Error='transport-failure' } }
} -ThrottleLimit 4
New-Item -ItemType Directory -Path audit-results -Force | Out-Null
$results | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath audit-results/template-images.json
$results | Where-Object { -not $_.Passed } | Format-Table Name,Kind,Status,Error
[pscustomobject]@{Passed=@($results | Where-Object Passed).Count; Failed=@($results | Where-Object { -not $_.Passed }).Count} | ConvertTo-Json -Compress
if (@($results | Where-Object { -not $_.Passed }).Count) { exit 1 }
