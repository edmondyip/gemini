extends CharacterBody2D

## 8-direction controller for the Mesh2Sprite-baked Goose character.
## Sheet layout (512x512, 8x8 grid of 64x64 cells):
##   Columns (hframes = 8): walk animation frames 0..7
##   Rows (vframes = 8, CW from South):
##     0: South (Down)
##     1: South-West (Down-Left)
##     2: West (Left)
##     3: North-West (Up-Left)
##     4: North (Up)
##     5: North-East (Up-Right)
##     6: East (Right)
##     7: South-East (Down-Right)

const MOVE_SPEED := 140.0
const WALK_FPS := 10.0
const EDGE_MARGIN := Vector2(36.0, 48.0)

@onready var sprite: Sprite2D = $Sprite2D
@onready var mouse_torch: PointLight2D = get_node_or_null("../MouseTorch")

var _direction_row: int = 0
var _anim_time: float = 0.0
var _walk_frame: int = 0


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_SPACE and mouse_torch != null:
			mouse_torch.enabled = not mouse_torch.enabled


func _physics_process(delta: float) -> void:
	if mouse_torch != null and mouse_torch.enabled:
		mouse_torch.global_position = get_global_mouse_position()

	var input_dir := _get_move_input()
	if input_dir != Vector2.ZERO:
		input_dir = input_dir.normalized()
		velocity = input_dir * MOVE_SPEED
		_direction_row = _vector_to_row(input_dir)
		_anim_time += delta * WALK_FPS
		_walk_frame = int(_anim_time) % sprite.hframes
	else:
		velocity = Vector2.ZERO
		_anim_time = 0.0
		_walk_frame = 0

	move_and_slide()
	_clamp_to_visible_bounds()
	sprite.frame_coords = Vector2i(_walk_frame, _direction_row)


func _clamp_to_visible_bounds() -> void:
	var visible_rect := get_viewport().get_visible_rect()
	var inv_xform := get_canvas_transform().affine_inverse()
	var top_left := inv_xform * visible_rect.position + EDGE_MARGIN
	var bottom_right := inv_xform * visible_rect.end - EDGE_MARGIN
	if top_left.x < bottom_right.x and top_left.y < bottom_right.y:
		position = position.clamp(top_left, bottom_right)


func _get_move_input() -> Vector2:
	var x := 0.0
	var y := 0.0
	if Input.is_key_pressed(KEY_D) or Input.is_action_pressed("ui_right"):
		x += 1.0
	if Input.is_key_pressed(KEY_A) or Input.is_action_pressed("ui_left"):
		x -= 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_action_pressed("ui_down"):
		y += 1.0
	if Input.is_key_pressed(KEY_W) or Input.is_action_pressed("ui_up"):
		y -= 1.0
	return Vector2(x, y)


func _vector_to_row(dir: Vector2) -> int:
	# dir.angle() is 0 for East, +PI/2 for South; shift by -PI/2 so South maps to row 0.
	return wrapi(roundi((dir.angle() - PI * 0.5) / (TAU / 8.0)), 0, 8)
