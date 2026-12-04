import AppKit

let directory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let sizes = [16, 32, 128, 256, 512]
for points in sizes {
    for scale in [1, 2] {
        let pixels = points * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
            bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        let context = NSGraphicsContext.current!.cgContext
        context.scaleBy(x: CGFloat(pixels) / 1024, y: CGFloat(pixels) / 1024)
        func draw(_ rect: CGRect, radius: CGFloat, color: UInt32) {
            NSColor(red: CGFloat((color >> 16) & 255) / 255, green: CGFloat((color >> 8) & 255) / 255,
                blue: CGFloat(color & 255) / 255, alpha: 1).setFill()
            NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius).fill()
        }
        draw(CGRect(x: 72, y: 72, width: 880, height: 880), radius: 194, color: 0x23272e)
        for y in [313, 496, 679] {
            draw(CGRect(x: 205, y: y, width: 614, height: 10), radius: 5, color: 0x3e4452)
        }
        draw(CGRect(x: 212, y: 651, width: 374, height: 66), radius: 18, color: 0x61afef)
        draw(CGRect(x: 342, y: 468, width: 459, height: 66), radius: 18, color: 0xe5c07b)
        draw(CGRect(x: 504, y: 285, width: 244, height: 66), radius: 18, color: 0x98c379)
        NSGraphicsContext.restoreGraphicsState()
        let suffix = scale == 2 ? "@2x" : ""
        try bitmap.representation(using: .png, properties: [:])!.write(to: directory
            .appendingPathComponent("icon_\(points)x\(points)\(suffix).png"))
    }
}
