# Existing TPX plane path/wordmarks and the operator-panel component, composed
# without external image services or new logo artwork. Output is an opaque PNG.
Add-Type -AssemblyName System.Drawing
$targetFile = Join-Path $PSScriptRoot '../public/integrations/tpx-domain-manager/assets/featured.png'
$bitmap = [System.Drawing.Bitmap]::new(1920,1080,[System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$canvas = [System.Drawing.Graphics]::FromImage($bitmap)
$canvas.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$canvas.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
function Brush($hex) { [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($hex)) }
function Label($text,$x,$y,$size,$color='#F3F6FC',$bold=$false) {
  $style = if($bold){[System.Drawing.FontStyle]::Bold}else{[System.Drawing.FontStyle]::Regular}
  $font = [System.Drawing.Font]::new('Segoe UI',[single]$size,$style,[System.Drawing.GraphicsUnit]::Pixel)
  $ink = Brush $color
  $canvas.DrawString($text,$font,$ink,[single]$x,[single]$y)
  $font.Dispose();$ink.Dispose()
}
function Panel($x,$y,$w,$h,$radius,$fill,$outline) {
  $shape=[System.Drawing.Drawing2D.GraphicsPath]::new();$diameter=$radius*2
  $shape.AddArc($x,$y,$diameter,$diameter,180,90);$shape.AddArc(($x+$w-$diameter),$y,$diameter,$diameter,270,90)
  $shape.AddArc(($x+$w-$diameter),($y+$h-$diameter),$diameter,$diameter,0,90);$shape.AddArc($x,($y+$h-$diameter),$diameter,$diameter,90,90);$shape.CloseFigure()
  $ink=Brush $fill;$pen=[System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml($outline),2)
  $canvas.FillPath($ink,$shape);$canvas.DrawPath($pen,$shape);$shape.Dispose();$ink.Dispose();$pen.Dispose()
}
$gradient=[System.Drawing.Drawing2D.LinearGradientBrush]::new([System.Drawing.Rectangle]::new(0,0,1920,1080),[System.Drawing.ColorTranslator]::FromHtml('#172D4B'),[System.Drawing.ColorTranslator]::FromHtml('#020617'),35)
$canvas.FillRectangle($gradient,0,0,1920,1080);$gradient.Dispose()
# Decorative runway rules are outside the critical 20% safe area.
$rule=[System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#344359'),2)
$canvas.DrawLine($rule,230,180,1690,180);$canvas.DrawLine($rule,230,900,1690,900);$rule.Dispose()
# Reuse the dashboard's airplane path: M22 2 9 15 M22 2l-7 20-6-7-7-6z.
$plane=[System.Drawing.Drawing2D.GraphicsPath]::new()
$plane.AddLines([System.Drawing.PointF[]]@([System.Drawing.PointF]::new(22,2),[System.Drawing.PointF]::new(9,15)))
$plane.StartFigure();$plane.AddLines([System.Drawing.PointF[]]@([System.Drawing.PointF]::new(22,2),[System.Drawing.PointF]::new(15,22),[System.Drawing.PointF]::new(9,15),[System.Drawing.PointF]::new(2,9),[System.Drawing.PointF]::new(22,2)))
$matrix=[System.Drawing.Drawing2D.Matrix]::new();$matrix.Scale(1.9,1.9);$matrix.Translate(215,126);$plane.Transform($matrix)
$pen=[System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#F0C56D'),3);$canvas.DrawPath($pen,$plane);$pen.Dispose();$plane.Dispose();$matrix.Dispose()
Label 'TRAVELPRO' 470 236 34 '#F3F6FC' $true
Label 'X' 679 236 34 '#F0C56D' $true
Label 'PRIVATE INTEGRATION' 402 328 20 '#F0C56D' $true
Label 'TPX Domain' 396 380 63 '#FFFFFF' $true
Label 'Manager' 396 454 63 '#FFFFFF' $true
Label 'One project.' 402 554 31 '#D5DEEB'
Label 'Operator-controlled access.' 402 600 31 '#D5DEEB'
Label 'Callista Digital' 402 773 28 '#F0C56D' $true
Label 'Internal TPX infrastructure' 402 818 20 '#B7C6DA'
# A component-level excerpt of the real setup panel, not a full-window screenshot.
Panel 1020 260 500 552 22 '#0B1930' '#A38853'
Label 'SUPER ADMIN' 1050 292 19 '#F0C56D' $true
Label 'TPX Domain Manager' 1050 341 32 '#FFFFFF' $true
Label 'Private Preview infrastructure' 1050 396 23 '#C8D5E6'
Panel 1050 464 440 80 12 '#192941' '#4C607E'
Label 'Project scope: travelprox' 1070 486 24 '#E1E8F2'
Panel 1050 573 440 72 12 '#F0C56D' '#F0C56D'
Label 'Authorize installation in Vercel' 1070 594 24 '#091426' $true
Label 'Domain automation disabled' 1050 680 24 '#F8DFAC'
Label 'Operator interface component preview' 1050 753 18 '#B7C6DA'
$bitmap.Save([System.IO.Path]::GetFullPath($targetFile),[System.Drawing.Imaging.ImageFormat]::Png)
$canvas.Dispose();$bitmap.Dispose()
Write-Output ([System.IO.Path]::GetFullPath($targetFile))
