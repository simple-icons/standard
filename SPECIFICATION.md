# Simple Icons Standard

Draft 0.1 defines a standalone monochrome SVG file. Any source library or converter can produce a conforming file. A library can keep its own naming rules, metadata, licenses and source artwork.

## File requirements

A conforming square has this form.

```svg
<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>Square</title><path d="M0 0H24V24H0Z"/></svg>
```

| Rule | Requirement |
| --- | --- |
| Structure | Use exactly the elements and attributes shown, in the same order. The title and path data vary by icon. The single path can contain multiple subpaths and must use the default nonzero fill rule. |
| Serialization | Use one UTF-8 line, double quotes, a self-closing path, no declaration, no extra markup and no trailing newline. |
| Title | Include a nonempty title without leading or trailing whitespace. Escape `&`, `<` and `>` and encode non-ASCII characters with decimal character references. |
| Path | Use valid SVG path data. Each number must be finite and have at most five effective decimal places after applying its exponent. Negative zero is forbidden. |
| Geometry | Measure path bounds including curve extrema. Round dimensions and center coordinates to three decimal places. Both dimensions must be positive, the longer side must equal 24 and both center coordinates must be within 0.001 of 12. |
| Coverage | An unstyled rendering on a transparent 512 × 512 canvas must have visible fill. |

Check the saved bytes with `validate`. File conformance alone cannot establish fidelity to the source, the right to distribute artwork or eligibility for the Simple Icons repository.

## Conversion guidance

1. Resolve local references, style inheritance and transforms. Preserve the pen shape under nonuniform transforms by expanding strokes in local coordinates. Respect line caps, joins, clipping, fill rules and drawing order.
2. Ignore zero-alpha paint. Treat different nonzero opacity levels of the same color as distinct paints. Preserve compositing in the source preview. Use solid regions for the monochrome result. For a single paint, merge overlapping shapes. For multiple paints, honor an explicit treatment or select one automatically and report the choice. Union preserves the outer silhouette, cutout removes visible selected colors and gap introduces a transparent separation. Mixed can apply different treatments to separate regions of the source silhouette. Within one connected region, it can remove selected paints first and then separate the remaining paints with gaps. Keep holes with their surrounding contours. White is opaque. A gap of 0.5 output units is a starting point.
3. Fit proportionally, center the bounds, optimize and validate the serialized output. Repeated conversion with the same title and settings should preserve an already conforming file.
4. Compare independently rendered alpha channels at 512 × 512. The reference converter divides the sum of absolute differences by the sum of per-pixel maximum alpha values. It accepts an optimization error of at most 0.005. For union, compare against the fitted source with nonzero paints made opaque. For cutout, gap and mixed, compare against the unrounded edited geometry. Report the difference from the original alpha separately. Inspect small details at the intended display size.
5. Report ambiguous treatments, unsupported effects and excessive differences for review. Never infer a missing contour. A failed conversion must leave the source intact.

## Optional areas

A consumer may derive an array of standalone path data strings in the same coordinate system. Each filled island includes its holes. A filled island nested inside a hole forms its own area. Region indices carry no semantic meaning or stability guarantee. Repainting the areas in one color must preserve the original silhouette within the conversion tolerance.

Area data is separate from the canonical file. Merged boundaries and original colors require access to the source artwork.
