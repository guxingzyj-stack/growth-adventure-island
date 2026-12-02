# 生成启动图标（PNG）和 Android TV 的 banner
#
# 为什么不用矢量图（VectorDrawable）：
#   电视的 launcher 渲染矢量图标的老毛病不少——有的直接画不出来（空白图标），
#   有的干脆渲染时崩。启动图标一律用 PNG，这是最保险的做法。
#
# 为什么还要 banner：
#   Android TV 的桌面会用 banner（横图）当应用封面，不给的话在电视桌面上很不一样群。
#
# 用法：powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1
#
# ⚠️ 必须存成 UTF-8 带 BOM（PowerShell 5.1 的老毛病）。

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$res  = Join-Path $root 'android\app\src\main\res'

# 配色：跟电视端那套暖调浅色系一致
$BLUE   = [System.Drawing.Color]::FromArgb(255, 61, 127, 208)    # #3D7FD0
$CREAM  = [System.Drawing.Color]::FromArgb(255, 243, 239, 232)   # #F3EFE8
$WHITE  = [System.Drawing.Color]::White
$DARK   = [System.Drawing.Color]::FromArgb(255, 47, 51, 56)      # #2F3338

# 画一个粗的对勾
function Draw-Check($g, [double]$x, [double]$y, [double]$size, $color, [double]$width) {
  $pen = New-Object System.Drawing.Pen -ArgumentList @($color, [float]$width)
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $p1 = New-Object System.Drawing.PointF -ArgumentList @([float]($x + $size * 0.22), [float]($y + $size * 0.52))
  $p2 = New-Object System.Drawing.PointF -ArgumentList @([float]($x + $size * 0.42), [float]($y + $size * 0.72))
  $p3 = New-Object System.Drawing.PointF -ArgumentList @([float]($x + $size * 0.78), [float]($y + $size * 0.30))
  $pts = [System.Drawing.PointF[]]@($p1, $p2, $p3)
  $g.DrawLines($pen, $pts)
  $pen.Dispose()
}

# ---------------- 启动图标 ----------------
$sizes = @{
  'mipmap-mdpi'    = 48
  'mipmap-hdpi'    = 72
  'mipmap-xhdpi'   = 96
  'mipmap-xxhdpi'  = 144
  'mipmap-xxxhdpi' = 192
}
foreach ($dir in $sizes.Keys) {
  $size = $sizes[$dir]
  $outDir = Join-Path $res $dir
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  # 圆角蓝底
  $pad = [int]($size * 0.06)
  $box = [float]($size - 2 * $pad)
  $rect = New-Object System.Drawing.RectangleF -ArgumentList @([float]$pad, [float]$pad, $box, $box)
  $brush = New-Object System.Drawing.SolidBrush($BLUE)
  $g.FillEllipse($brush, $rect)
  $brush.Dispose()
  # 对勾
  Draw-Check $g $pad $pad $box $WHITE ([math]::Max(2, $size * 0.11))
  $g.Dispose()
  $path = Join-Path $outDir 'ic_launcher.png'
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output "  $dir/ic_launcher.png  ${size}x${size}"
}

# ---------------- TV banner ----------------
# banner 必须放在带密度的目录里（Android TV 规范是 xhdpi 的 320×180），
# 其余密度也要各放一份，否则 lint 会报「缺密度变体」。
function New-Banner($dir, $bw, $bh) {
  $bannerDir = Join-Path $res $dir
  New-Item -ItemType Directory -Force -Path $bannerDir | Out-Null
  $bmp = New-Object System.Drawing.Bitmap($bw, $bh)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $brush = New-Object System.Drawing.SolidBrush($BLUE)
  $g.FillRectangle($brush, 0, 0, $bw, $bh)
  $brush.Dispose()
  $k = $bw / 320.0          # 缩放系数
  Draw-Check $g (28 * $k) (44 * $k) (92 * $k) $WHITE (13 * $k)
  $font = New-Object System.Drawing.Font('Microsoft YaHei UI', [float](26 * $k), [System.Drawing.FontStyle]::Bold)
  $fg = New-Object System.Drawing.SolidBrush($WHITE)
  $g.DrawString('看片做题闸门', $font, $fg, [float](138 * $k), [float](62 * $k))
  $font2 = New-Object System.Drawing.Font('Microsoft YaHei UI', [float](13 * $k))
  $fg2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(220, 255, 255, 255))
  $g.DrawString('到点弹题 · 做完放行', $font2, $fg2, [float](140 * $k), [float](102 * $k))
  $g.Dispose()
  $bmp.Save((Join-Path $bannerDir 'app_banner.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output "  $dir/app_banner.png  ${bw}x${bh}"
}

New-Banner 'drawable-mdpi' 160 90
New-Banner 'drawable-hdpi' 240 135
New-Banner 'drawable-xhdpi' 320 180
New-Banner 'drawable-xxhdpi' 480 270

Write-Output ''
Write-Output '图标生成完毕。'
