Add-Type -AssemblyName System.Drawing

function DrawIcon {
    param([int]$size, [string]$outPath)

    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g   = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

    $bg   = [System.Drawing.Color]::FromArgb(11, 15, 25)
    $teal = [System.Drawing.Color]::FromArgb(20, 184, 166)

    $g.Clear($bg)

    # Rounded background clip
    $cr = [int]($size * 0.18)
    $rp = New-Object System.Drawing.Drawing2D.GraphicsPath
    $rp.AddArc(0, 0, $cr*2, $cr*2, 180, 90)
    $rp.AddArc($size-$cr*2, 0, $cr*2, $cr*2, 270, 90)
    $rp.AddArc($size-$cr*2, $size-$cr*2, $cr*2, $cr*2, 0, 90)
    $rp.AddArc(0, $size-$cr*2, $cr*2, $cr*2, 90, 90)
    $rp.CloseAllFigures()
    $g.SetClip($rp)
    $g.Clear($bg)
    $g.ResetClip()

    # Pen
    $pw  = [float][Math]::Max(1.5, $size * 0.085)
    $pen = New-Object System.Drawing.Pen($teal, $pw)
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap   = [System.Drawing.Drawing2D.LineCap]::Round

    # Envelope rect
    $pad  = [int]($size * 0.14)
    $envX = $pad
    $envY = [int]($size * 0.24)
    $envW = $size - $pad * 2
    $envH = [int]($size * 0.50)
    $er   = [int]($size * 0.07)

    $ep = New-Object System.Drawing.Drawing2D.GraphicsPath
    $ep.AddArc($envX, $envY, $er*2, $er*2, 180, 90)
    $ep.AddArc($envX+$envW-$er*2, $envY, $er*2, $er*2, 270, 90)
    $ep.AddArc($envX+$envW-$er*2, $envY+$envH-$er*2, $er*2, $er*2, 0, 90)
    $ep.AddArc($envX, $envY+$envH-$er*2, $er*2, $er*2, 90, 90)
    $ep.CloseAllFigures()
    $g.DrawPath($pen, $ep)

    # V-flap
    $fp = New-Object System.Drawing.Pen($teal, [float][Math]::Max(1.5, $size * 0.08))
    $fp.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $fp.EndCap   = [System.Drawing.Drawing2D.LineCap]::Round
    $mid = [float]($size / 2)
    $pts = [System.Drawing.PointF[]] @(
        [System.Drawing.PointF]::new([float]($envX + 2), [float]($envY + 2)),
        [System.Drawing.PointF]::new($mid, [float]($envY + $envH * 0.52)),
        [System.Drawing.PointF]::new([float]($envX + $envW - 2), [float]($envY + 2))
    )
    $g.DrawLines($fp, $pts)

    # Badge (48+)
    if ($size -ge 48) {
        $cx = [float]($size * 0.72)
        $cy = [float]($size * 0.70)
        $r  = [float]($size * 0.17)
        $bgb = New-Object System.Drawing.SolidBrush($bg)
        $g.FillEllipse($bgb, $cx-$r-2, $cy-$r-2, ($r+2)*2, ($r+2)*2)
        $bp = New-Object System.Drawing.Pen($teal, [float][Math]::Max(1.5, $size * 0.07))
        $g.DrawEllipse($bp, $cx-$r, $cy-$r, $r*2, $r*2)
        $ck = New-Object System.Drawing.Pen($teal, [float][Math]::Max(1.5, $size * 0.08))
        $ck.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
        $ck.EndCap   = [System.Drawing.Drawing2D.LineCap]::Round
        $ck.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
        $cpts = [System.Drawing.PointF[]] @(
            [System.Drawing.PointF]::new($cx - $r*0.44, $cy + $r*0.05),
            [System.Drawing.PointF]::new($cx - $r*0.05, $cy + $r*0.44),
            [System.Drawing.PointF]::new($cx + $r*0.50, $cy - $r*0.35)
        )
        $g.DrawLines($ck, $cpts)
    }

    $g.Dispose()
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "Created: $outPath"
}

DrawIcon -size 128 -outPath "d:\EmailClassifier\icons\icon128.png"
DrawIcon -size 48  -outPath "d:\EmailClassifier\icons\icon48.png"
DrawIcon -size 16  -outPath "d:\EmailClassifier\icons\icon16.png"
Write-Host "All icons generated successfully."
