extends Sprite2D

## Generates a seamless 32x32 pixel-art dark stone tile texture at runtime
## so the dungeon floor reacts to 2D lights without extra external assets.

func _ready() -> void:
	var img := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	var base := Color(0.24, 0.26, 0.32, 1.0)
	var alt := Color(0.27, 0.29, 0.35, 1.0)
	var mortar := Color(0.16, 0.17, 0.22, 1.0)
	var speck := Color(0.31, 0.33, 0.40, 1.0)

	for y in 32:
		for x in 32:
			var is_mortar := (y == 0 or y == 16)
			if y < 16 and (x == 0):
				is_mortar = true
			elif y >= 16 and (x == 16):
				is_mortar = true

			if is_mortar:
				img.set_pixel(x, y, mortar)
			else:
				var c := base if ((x / 16 + y / 16) % 2 == 0) else alt
				if ((x * 7 + y * 13) % 29) == 0:
					c = speck
				img.set_pixel(x, y, c)

	texture = ImageTexture.create_from_image(img)
