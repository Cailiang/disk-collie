//! Bounded, read-only JPEG/PNG similarity suggestions. Never cleanup authority.
use super::{Entry, Index};
use image::{DynamicImage, ImageDecoder, ImageReader, imageops::FilterType};
use serde_json::{json, Value};
use std::{collections::HashSet, fs::File, io::{Cursor, Read}, time::Instant};

const MAX_BYTES: u64 = 32 * 1024 * 1024;
const MAX_PHOTOS: usize = 4000;

fn supported(name: &str) -> bool {
    matches!(name.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str(), "jpg" | "jpeg" | "png")
}

fn decode(index: &Index, id: usize) -> Result<(Entry, DynamicImage), String> {
    let entry = index.validate(id)?;
    let library = std::path::Path::new(&entry.path).components().any(|part| {
        let name=part.as_os_str().to_string_lossy().to_ascii_lowercase();
        name.ends_with(".photoslibrary") || name.ends_with(".photolibrary")
    });
    if entry.directory || entry.size > MAX_BYTES || library || !supported(&entry.name) { return Err("storage.photoUnsupported".into()); }
    let mut data = Vec::new();
    File::open(&entry.path).map_err(|e| e.to_string())?.take(MAX_BYTES + 1).read_to_end(&mut data).map_err(|e| e.to_string())?;
    if data.len() as u64 > MAX_BYTES { return Err("storage.photoUnsupported".into()); }
    let mut reader = ImageReader::new(Cursor::new(data)).with_guessed_format().map_err(|e| e.to_string())?;
    if !matches!(reader.format(), Some(image::ImageFormat::Jpeg | image::ImageFormat::Png)) { return Err("storage.photoUnsupported".into()); }
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(16384); limits.max_image_height = Some(16384); limits.max_alloc = Some(192 * 1024 * 1024);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|e| e.to_string())?;
    let (width, height) = decoder.dimensions();
    if u64::from(width) * u64::from(height) > 40_000_000 { return Err("storage.photoUnsupported".into()); }
    let orientation = decoder.orientation().map_err(|e| e.to_string())?;
    let mut image = DynamicImage::from_decoder(decoder).map_err(|e| e.to_string())?;
    image.apply_orientation(orientation);
    index.validate(id)?;
    Ok((entry, image))
}

#[derive(Clone)]
struct Signature { hash: u64, color: [i32; 3], width: u32, height: u32 }

fn signature(image: &DynamicImage) -> Signature {
    let small = image.resize_exact(9, 8, FilterType::Triangle).to_rgb8();
    let mut hash = 0u64; let mut color = [0i32; 3];
    let luminance = |p: &image::Rgb<u8>| -> u32 { 299 * p[0] as u32 + 587 * p[1] as u32 + 114 * p[2] as u32 };
    for y in 0..8 { for x in 0..8 {
        if luminance(small.get_pixel(x, y)) > luminance(small.get_pixel(x + 1, y)) { hash |= 1 << (y * 8 + x); }
    }}
    for pixel in small.pixels() { for i in 0..3 { color[i] += pixel[i] as i32; } }
    for value in &mut color { *value /= 72; }
    Signature { hash, color, width: image.width(), height: image.height() }
}

fn distance(a: &Signature, b: &Signature, threshold: u32) -> Option<u32> {
    let ratio = a.width as f64 / a.height as f64 / (b.width as f64 / b.height as f64);
    if !(0.95..=1.05).contains(&ratio) || a.color.iter().zip(b.color).any(|(a,b)| (a-b).abs()>24) { return None; }
    let distance = (a.hash ^ b.hash).count_ones();
    (distance <= threshold).then_some(distance)
}

pub(super) fn scan(index: &Index, request: u64, threshold: u32) -> Result<Value, String> {
    let started = Instant::now(); let mut photos = Vec::new(); let mut skipped = index.errors + index.skipped; let mut examined = 0;
    let mut limited = index.summary()["limited"].as_bool().unwrap_or(false); let mut seen = HashSet::new();
    for id in 0..index.entries.len() {
        let entry = &index.entries[id];
        if entry.directory || index.removed.contains(&id) || !supported(&entry.name) { continue; }
        if examined >= MAX_PHOTOS || started.elapsed().as_secs() >= 60 { limited = true; break; }
        examined += 1;
        match decode(index, id) {
            Ok((file, image)) => { if seen.insert(file.identity.clone()) { photos.push((file, signature(&image))); } else { skipped += 1; } },
            Err(_) => skipped += 1,
        }
        if examined % 20 == 0 { println!("{}", json!({"event":"progress","request":request,"phase":"sampling","entries":examined,"elapsedMs":started.elapsed().as_millis()})); }
    }
    // Largest resolution first, then stable path order; each group is anchored to one reference.
    photos.sort_by(|(a,sa),(b,sb)| (u64::from(sb.width)*u64::from(sb.height)).cmp(&(u64::from(sa.width)*u64::from(sa.height))).then_with(|| a.path.cmp(&b.path)));
    let mut assigned = HashSet::new(); let mut groups = Vec::new();
    for i in 0..photos.len() {
        if assigned.contains(&i) { continue; }
        let (file, reference) = &photos[i]; let mut group = vec![json!({"file":file,"width":reference.width,"height":reference.height,"distance":0})];
        for j in i+1..photos.len() {
            if assigned.contains(&j) { continue; }
            if let Some(d) = distance(reference, &photos[j].1, threshold) {
                let (other, sig) = &photos[j];
                group.push(json!({"file":other,"width":sig.width,"height":sig.height,"distance":d})); assigned.insert(j);
            }
        }
        if group.len()>1 { assigned.insert(i); groups.push(json!({"id":file.id.to_string(),"photos":group})); }
    }
    Ok(json!({"groups":groups,"examined":examined,"skipped":skipped,"limited":limited,"elapsedMs":started.elapsed().as_millis()}))
}

pub(super) fn preview(index: &Index, id: usize) -> Result<Value, String> {
    let (_, image) = decode(index, id)?;
    let small = image.thumbnail(960, 720).to_rgb8(); let mut bytes = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, 82).encode_image(&small).map_err(|e| e.to_string())?;
    Ok(json!({"bytes":bytes}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resized_photos_match_but_different_colors_and_aspects_do_not() {
        let image = DynamicImage::ImageRgb8(image::RgbImage::from_fn(160,120,|x,y| image::Rgb([(x*255/160) as u8,(y*255/120) as u8,80])));
        let a = signature(&image); let b = signature(&image.resize_exact(80,60,FilterType::Triangle));
        assert!(distance(&a,&b,4).is_some());
        let mut wrong = a.clone(); wrong.color=[250,250,250]; assert!(distance(&a,&wrong,8).is_none());
        wrong=a.clone();wrong.width=40;assert!(distance(&a,&wrong,8).is_none());
    }
    #[test]
    fn preview_checks_current_identity_and_limits_formats() {
        let dir=tempfile::tempdir().unwrap();let file=dir.path().join("photo.png");
        image::RgbImage::from_pixel(32,32,image::Rgb([1,2,3])).save(&file).unwrap();
        let mut index=Index::default();index.scan(dir.path().to_str().unwrap(),1).unwrap();
        let id=(0..index.entries.len()).find(|id|index.get(*id).unwrap().name=="photo.png").unwrap();
        assert!(preview(&index,id).unwrap()["bytes"].as_array().unwrap().len()>100);
        std::fs::write(&file,b"changed").unwrap();assert!(preview(&index,id).is_err());
        assert!(!supported("file.svg"));assert!(!supported("file.heic"));
    }
}
