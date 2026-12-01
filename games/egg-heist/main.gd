extends Node2D
## Egg Heist — a steal-and-escape stealth arcade game.
##
## Main mechanic: sneak to the guarded nest, grab an egg, and carry it back to
## your basket before the watch-bird's searchlight (or its chase) catches you.
## Twist: rarer eggs are heavier — worth more points, but they slow you down,
## so escaping the chase becomes a real gamble. Freezing in the light keeps you
## hidden; moving through it raises the alarm.

const VIEW_W := 1280.0
const VIEW_H := 720.0
const BASE_Y := 630.0
const BASE_CENTER := Vector2(640.0, 660.0)
const NEST_POS := Vector2(640.0, 150.0)
const MAX_EGGS := 3
const GRAB_RADIUS := 42.0
const DELIVER_RADIUS := 46.0
const CATCH_RADIUS := 30.0
const PLAYER_SPEED := 360.0
const CONE_RANGE := 520.0
const CONE_HALF := deg_to_rad(34.0)

# Palette
const C_BG := Color(0.078, 0.09, 0.19)
const C_BG2 := Color(0.12, 0.13, 0.27)
const C_GRASS := Color(0.18, 0.56, 0.36)
const C_NEST := Color(0.54, 0.35, 0.17)
const C_STRAW := Color(0.72, 0.52, 0.24)
const C_PLAYER := Color(1.0, 0.62, 0.31)
const C_PLAYER_DARK := Color(0.88, 0.48, 0.23)
const C_GUARD := Color(0.5, 0.5, 0.84)
const C_CONE := Color(1.0, 0.42, 0.32, 0.22)
const C_TEXT := Color(0.95, 0.95, 0.98)

enum State { TITLE, PLAY, GAMEOVER }

var egg_kinds := {
	"common": {"value": 1, "weight": 0.0, "r": 16.0, "color": Color(0.95, 0.92, 0.84)},
	"golden": {"value": 3, "weight": 0.16, "r": 20.0, "color": Color(1.0, 0.82, 0.29)},
	"rainbow": {"value": 6, "weight": 0.30, "r": 24.0, "color": Color(1.0, 0.42, 0.76)},
	"crystal": {"value": 10, "weight": 0.42, "r": 22.0, "color": Color(0.36, 0.88, 1.0)},
}

var state: int = State.TITLE
var autotest := false
var autotest_time := 0.0
var autotest_wait := 0.0

var score := 0
var best := 0
var level := 1
var hearts := 3

var player_pos := Vector2(640.0, 620.0)
var carried: Dictionary = {}
var invincible := 0.0
var moving := false

var eggs: Array = []
var guards: Array = []

var alert := 0.0
var chase_active := false

var pointer_on := false
var pointer_target := Vector2.ZERO

var shake := 0.0
var shake_off := Vector2.ZERO
var particles: Array = []
var popups: Array = []
var stars: Array = []

const SAVE_PATH := "user://save.cfg"


func _ready() -> void:
	randomize()
	for i in 40:
		stars.append(Vector2(randf_range(0.0, VIEW_W), randf_range(0.0, VIEW_H)))
	_load_best()
	_reset_round()
	if OS.get_cmdline_user_args().has("--autotest"):
		autotest = true
		state = State.PLAY
		print("[autotest] started")


func _process(delta: float) -> void:
	if autotest:
		autotest_time += delta
		if state == State.GAMEOVER:
			autotest_wait += delta
			if autotest_wait >= 0.8:
				autotest_wait = 0.0
				_restart()
		if autotest_time >= 20.0:
			print("[autotest] done score=%d level=%d" % [score, level])
			get_tree().quit()
			return

	_update_juice(delta)
	if state == State.PLAY:
		_update_play(delta)

	queue_redraw()


# ---------------------------------------------------------------- input

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		if event.keycode == KEY_SPACE or event.keycode == KEY_ENTER:
			if state == State.TITLE:
				_start_game()
			elif state == State.GAMEOVER:
				_restart()
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_handle_press(event.position)
		else:
			pointer_on = false
	elif event is InputEventScreenTouch:
		if event.pressed:
			_handle_press(event.position)
		else:
			pointer_on = false
	elif event is InputEventScreenDrag:
		pointer_target = event.position
	elif event is InputEventMouseMotion and pointer_on:
		pointer_target = event.position


func _handle_press(pos: Vector2) -> void:
	if state == State.TITLE:
		_start_game()
	elif state == State.GAMEOVER:
		_restart()
	else:
		pointer_on = true
		pointer_target = pos


func _start_game() -> void:
	_reset_round()
	state = State.PLAY


func _restart() -> void:
	_start_game()


# ---------------------------------------------------------------- game flow

func _load_best() -> void:
	var cf := ConfigFile.new()
	if cf.load(SAVE_PATH) == OK:
		best = int(cf.get_value("game", "best", 0))


func _save_best() -> void:
	var cf := ConfigFile.new()
	cf.set_value("game", "best", best)
	cf.save(SAVE_PATH)


func _reset_round() -> void:
	score = 0
	level = 1
	hearts = 3
	alert = 0.0
	chase_active = false
	invincible = 0.0
	carried = {}
	player_pos = Vector2(640.0, 620.0)
	pointer_on = false
	eggs.clear()
	guards.clear()
	particles.clear()
	popups.clear()
	_make_guard(Vector2(640.0, 66.0), 0.0)
	for i in MAX_EGGS:
		_spawn_egg()


func _game_over() -> void:
	state = State.GAMEOVER
	if score > best:
		best = score
		_save_best()


# ---------------------------------------------------------------- guards

func _make_guard(pos: Vector2, phase: float) -> void:
	guards.append({
		"pos": pos,
		"base": pos,
		"cone_center": PI / 2.0,
		"cone_angle": PI / 2.0,
		"amp": 0.9,
		"speed": 1.1,
		"phase": phase,
		"chasing": false,
		"chase_timer": 0.0,
	})


func _in_cone(g: Dictionary) -> bool:
	var v: Vector2 = player_pos - g["pos"]
	var dist := v.length()
	if dist > CONE_RANGE:
		return false
	var a := wrapf(v.angle() - g["cone_angle"], -PI, PI)
	return absf(a) <= CONE_HALF


func _in_any_cone() -> bool:
	for g in guards:
		if _in_cone(g):
			return true
	return false


func _nearest_seeing_guard():
	var best = null
	var bd := INF
	for g in guards:
		if _in_cone(g):
			var d: float = g["pos"].distance_to(player_pos)
			if d < bd:
				bd = d
				best = g
	return best


func _start_chase() -> void:
	chase_active = true
	var g = _nearest_seeing_guard()
	if g == null:
		g = guards[0]
	g["chasing"] = true
	g["chase_timer"] = 3.2
	shake = 0.25


# ---------------------------------------------------------------- per-frame play

func _update_play(delta: float) -> void:
	var t := Time.get_ticks_msec() / 1000.0
	var sweep_mult := 1.0 + (level - 1) * 0.08
	for g in guards:
		g["cone_angle"] = g["cone_center"] + sin(t * g["speed"] * sweep_mult + g["phase"]) * g["amp"]

	if level >= 5 and guards.size() < 2:
		_make_guard(Vector2(150.0, 80.0), 1.6)
	if level >= 9 and guards.size() < 3:
		_make_guard(Vector2(1130.0, 80.0), 2.4)

	_move_player(delta)
	_try_pickup()
	_try_deliver()
	_update_alert(delta)
	_update_chase(delta)


func _move_player(delta: float) -> void:
	var dir: Vector2
	if autotest:
		dir = _bot_dir()
	else:
		dir = _get_move_dir()
	moving = dir != Vector2.ZERO
	var sp: float = PLAYER_SPEED * (1.0 - float(carried.get("weight", 0.0)))
	player_pos += dir * sp * delta
	player_pos.x = clampf(player_pos.x, 30.0, VIEW_W - 30.0)
	player_pos.y = clampf(player_pos.y, 30.0, VIEW_H - 14.0)


func _get_move_dir() -> Vector2:
	var dir := Vector2.ZERO
	if Input.is_key_pressed(KEY_LEFT) or Input.is_key_pressed(KEY_A):
		dir.x -= 1.0
	if Input.is_key_pressed(KEY_RIGHT) or Input.is_key_pressed(KEY_D):
		dir.x += 1.0
	if Input.is_key_pressed(KEY_UP) or Input.is_key_pressed(KEY_W):
		dir.y -= 1.0
	if Input.is_key_pressed(KEY_DOWN) or Input.is_key_pressed(KEY_S):
		dir.y += 1.0
	if dir != Vector2.ZERO:
		return dir.normalized()
	if pointer_on:
		var to := pointer_target - player_pos
		if to.length() > 14.0:
			return to.normalized()
	return Vector2.ZERO


func _bot_dir() -> Vector2:
	var target: Vector2
	if carried.is_empty():
		var bd := INF
		for e in eggs:
			var d: float = player_pos.distance_to(e["pos"])
			if d < bd:
				bd = d
				target = e["pos"]
		if target == Vector2.ZERO:
			target = NEST_POS
	else:
		target = BASE_CENTER
	if alert > 0.35 and _in_any_cone():
		return Vector2.ZERO
	var to := target - player_pos
	if to.length() < 8.0:
		return Vector2.ZERO
	return to.normalized()


func _try_pickup() -> void:
	if not carried.is_empty():
		return
	for i in range(eggs.size() - 1, -1, -1):
		var e: Dictionary = eggs[i]
		if player_pos.distance_to(e["pos"]) < GRAB_RADIUS:
			carried = e
			eggs.remove_at(i)
			_spawn_egg()
			_spawn_particles(e["pos"], e["color"], 8)
			break


func _try_deliver() -> void:
	if carried.is_empty():
		return
	if player_pos.distance_to(BASE_CENTER) < DELIVER_RADIUS:
		var v: int = carried["value"]
		score += v
		level += 1
		_spawn_particles(BASE_CENTER, carried["color"], 12)
		_popup("+%d" % v, BASE_CENTER + Vector2(0.0, -30.0), carried["color"])
		carried = {}


func _update_alert(delta: float) -> void:
	if invincible > 0.0:
		alert = maxf(0.0, alert - 0.5 * delta)
		return
	if chase_active:
		alert = 1.0
		return
	if _in_any_cone() and moving:
		alert = minf(1.0, alert + _alert_rate() * delta)
	else:
		alert = maxf(0.0, alert - 0.4 * delta)
	if alert >= 1.0:
		_start_chase()


func _update_chase(delta: float) -> void:
	for g in guards:
		if g["chasing"]:
			g["chase_timer"] -= delta
			var to: Vector2 = player_pos - g["pos"]
			var dist := to.length()
			if dist > 4.0:
				g["pos"] += to.normalized() * _chase_speed() * delta
			if dist < CATCH_RADIUS:
				_caught(g)
				break
			elif g["chase_timer"] <= 0.0:
				g["chasing"] = false
				chase_active = false
				alert = 0.0
		else:
			g["pos"] = g["pos"].lerp(g["base"], minf(1.0, delta * 5.0))


func _caught(g: Dictionary) -> void:
	if invincible > 0.0:
		return
	hearts -= 1
	shake = 0.5
	_spawn_particles(player_pos, Color(1.0, 0.35, 0.3), 14)
	if not carried.is_empty():
		carried["pos"] = NEST_POS + Vector2(randf_range(-60.0, 60.0), randf_range(-10.0, 30.0))
		eggs.append(carried)
		carried = {}
	invincible = 1.5
	var gpos: Vector2 = g["pos"]
	var kb: Vector2 = (player_pos - gpos).normalized()
	player_pos += kb * 60.0
	player_pos.x = clampf(player_pos.x, 30.0, VIEW_W - 30.0)
	player_pos.y = clampf(player_pos.y, 30.0, VIEW_H - 14.0)
	g["chasing"] = false
	chase_active = false
	alert = 0.0
	if hearts <= 0:
		_game_over()


# ---------------------------------------------------------------- eggs

func _spawn_egg() -> void:
	var kind := _pick_kind()
	var data: Dictionary = egg_kinds[kind]
	var pos := NEST_POS + Vector2(randf_range(-80.0, 80.0), randf_range(-14.0, 34.0))
	eggs.append({
		"pos": pos,
		"kind": kind,
		"value": data["value"],
		"weight": data["weight"],
		"r": data["r"],
		"color": data["color"],
	})


func _pick_kind() -> String:
	var t := clampf((level - 1) / 12.0, 0.0, 1.0)
	var roll := randf()
	var crystal_p := 0.05 + 0.28 * t
	var rainbow_p := 0.12 + 0.20 * t
	var golden_p := 0.28 + 0.12 * t
	if roll < crystal_p:
		return "crystal"
	if roll < crystal_p + rainbow_p:
		return "rainbow"
	if roll < crystal_p + rainbow_p + golden_p:
		return "golden"
	return "common"


# ---------------------------------------------------------------- difficulty

func _alert_rate() -> float:
	return 0.5 * (1.0 + (level - 1) * 0.08)


func _chase_speed() -> float:
	return minf(470.0, 320.0 + (level - 1) * 14.0)


# ---------------------------------------------------------------- juice

func _update_juice(delta: float) -> void:
	shake = maxf(0.0, shake - delta)
	if shake > 0.0:
		shake_off = Vector2(randf_range(-1.0, 1.0), randf_range(-1.0, 1.0)) * 8.0 * (shake / 0.5)
	else:
		shake_off = Vector2.ZERO
	invincible = maxf(0.0, invincible - delta)
	for i in range(particles.size() - 1, -1, -1):
		var p: Dictionary = particles[i]
		p["life"] -= delta
		if p["life"] <= 0.0:
			particles.remove_at(i)
			continue
		p["pos"] += p["vel"] * delta
		p["vel"] = p["vel"] * 0.9
		p["vel"].y += 30.0 * delta
	for i in range(popups.size() - 1, -1, -1):
		var pp: Dictionary = popups[i]
		pp["life"] -= delta
		pp["pos"].y -= 42.0 * delta
		if pp["life"] <= 0.0:
			popups.remove_at(i)


func _spawn_particles(pos: Vector2, color: Color, n: int) -> void:
	for i in n:
		particles.append({
			"pos": pos,
			"vel": Vector2(randf_range(-160.0, 160.0), randf_range(-220.0, -40.0)),
			"life": randf_range(0.3, 0.8),
			"color": color,
			"r": randf_range(2.0, 5.0),
		})


func _popup(text: String, pos: Vector2, color: Color) -> void:
	popups.append({"text": text, "pos": pos, "life": 0.9, "color": color})


# ---------------------------------------------------------------- drawing

func _draw() -> void:
	# Static background (covers any aspect expansion).
	draw_rect(Rect2(-2000.0, -2000.0, VIEW_W + 4000.0, VIEW_H + 4000.0), C_BG)
	draw_circle(Vector2(200.0, 180.0), 120.0, C_BG2)
	draw_circle(Vector2(1100.0, 90.0), 90.0, C_BG2)

	# Shaken world layer.
	draw_set_transform(shake_off, 0.0, Vector2.ONE)
	for s in stars:
		draw_circle(s, 1.5, Color(1.0, 1.0, 1.0, 0.5))
	_draw_base()
	_draw_nest()
	for g in guards:
		_draw_guard(g)
	for e in eggs:
		_draw_egg(e["pos"], e["r"], e["color"], e["kind"])
	_draw_player()
	if not carried.is_empty():
		_draw_egg(player_pos + Vector2(0.0, -34.0), carried["r"], carried["color"], carried["kind"])
	for p in particles:
		draw_circle(p["pos"], p["r"], p["color"])
	var font := ThemeDB.fallback_font
	for pp in popups:
		draw_string(font, pp["pos"], pp["text"], HORIZONTAL_ALIGNMENT_LEFT, -1.0, 22, pp["color"])
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

	# Screen-space HUD.
	_draw_hud()


func _draw_base() -> void:
	draw_rect(Rect2(0.0, BASE_Y, VIEW_W, VIEW_H - BASE_Y), C_GRASS)
	draw_circle(BASE_CENTER, 56.0, Color(0.16, 0.5, 0.32, 0.6))
	draw_arc(BASE_CENTER, 56.0, 0.0, TAU, 40, Color(0.75, 0.95, 0.8, 0.9), 3.0)
	# Basket.
	var basket := PackedVector2Array([
		Vector2(596.0, 660.0), Vector2(684.0, 660.0),
		Vector2(668.0, 706.0), Vector2(612.0, 706.0),
	])
	draw_colored_polygon(basket, C_NEST)
	draw_line(Vector2(600.0, 676.0), Vector2(680.0, 676.0), C_STRAW, 4.0)


func _draw_nest() -> void:
	draw_circle(NEST_POS + Vector2(0.0, 10.0), 62.0, C_NEST)
	draw_circle(NEST_POS + Vector2(0.0, -4.0), 44.0, C_STRAW)
	for i in 6:
		var a := TAU * i / 6.0 + 0.3
		var p1: Vector2 = NEST_POS + Vector2(cos(a), sin(a)) * 30.0
		var p2: Vector2 = NEST_POS + Vector2(cos(a + 0.4), sin(a + 0.4)) * 44.0
		draw_line(p1, p2, C_NEST.darkened(0.2), 2.0)


func _draw_guard(g: Dictionary) -> void:
	if state == State.PLAY:
		_draw_cone(g)
	var p: Vector2 = g["pos"]
	if g["chasing"]:
		draw_circle(p, 26.0, Color(1.0, 0.4, 0.35, 0.3))
	draw_circle(p, 20.0, C_GUARD)
	var wing := PackedVector2Array([p + Vector2(-14.0, -2.0), p + Vector2(-27.0, 6.0), p + Vector2(-10.0, 10.0)])
	draw_colored_polygon(wing, C_GUARD.darkened(0.25))
	var beak := PackedVector2Array([p + Vector2(6.0, -6.0), p + Vector2(22.0, 0.0), p + Vector2(6.0, 6.0)])
	draw_colored_polygon(beak, Color(1.0, 0.82, 0.29))
	draw_circle(p + Vector2(2.0, -6.0), 3.5, Color(0.1, 0.1, 0.1))


func _draw_cone(g: Dictionary) -> void:
	var ang: float = g["cone_angle"]
	var pts := PackedVector2Array()
	pts.append(g["pos"])
	var steps := 24
	for i in steps + 1:
		var a := ang - CONE_HALF + (2.0 * CONE_HALF) * i / steps
		pts.append(g["pos"] + Vector2(cos(a), sin(a)) * CONE_RANGE)
	draw_colored_polygon(pts, C_CONE)
	var l1: Vector2 = g["pos"] + Vector2(cos(ang - CONE_HALF), sin(ang - CONE_HALF)) * CONE_RANGE
	var l2: Vector2 = g["pos"] + Vector2(cos(ang + CONE_HALF), sin(ang + CONE_HALF)) * CONE_RANGE
	draw_line(g["pos"], l1, Color(1.0, 0.4, 0.35, 0.5), 2.0)
	draw_line(g["pos"], l2, Color(1.0, 0.4, 0.35, 0.5), 2.0)


func _draw_egg(pos: Vector2, r: float, color: Color, kind: String) -> void:
	var pts := PackedVector2Array()
	var steps := 20
	for i in steps:
		var a := TAU * i / steps
		pts.append(pos + Vector2(cos(a) * r, sin(a) * r * 1.28))
	draw_colored_polygon(pts, color)
	if kind == "rainbow":
		draw_circle(pos, r * 0.5, Color(0.78, 0.97, 1.0, 0.9))
	elif kind == "crystal":
		var d := PackedVector2Array([
			pos + Vector2(0.0, -r * 0.5), pos + Vector2(r * 0.4, 0.0),
			pos + Vector2(0.0, r * 0.5), pos + Vector2(-r * 0.4, 0.0),
		])
		draw_colored_polygon(d, Color(1.0, 1.0, 1.0, 0.7))
	draw_circle(pos + Vector2(-r * 0.3, -r * 0.4), r * 0.26, Color(1.0, 1.0, 1.0, 0.5))


func _draw_player() -> void:
	var p := player_pos
	if invincible > 0.0 and int(invincible * 10.0) % 2 == 0:
		return
	var tail := PackedVector2Array([p + Vector2(-14.0, 0.0), p + Vector2(-30.0, -6.0), p + Vector2(-28.0, 8.0)])
	draw_colored_polygon(tail, C_PLAYER_DARK)
	draw_circle(p, 18.0, C_PLAYER)
	var ear_l := PackedVector2Array([p + Vector2(-10.0, -14.0), p + Vector2(-6.0, -30.0), p + Vector2(-1.0, -16.0)])
	draw_colored_polygon(ear_l, C_PLAYER)
	var ear_r := PackedVector2Array([p + Vector2(4.0, -15.0), p + Vector2(10.0, -29.0), p + Vector2(12.0, -14.0)])
	draw_colored_polygon(ear_r, C_PLAYER)
	draw_circle(p + Vector2(-6.0, -4.0), 2.5, Color(0.1, 0.1, 0.1))
	draw_circle(p + Vector2(6.0, -4.0), 2.5, Color(0.1, 0.1, 0.1))


func _draw_hud() -> void:
	var font := ThemeDB.fallback_font
	match state:
		State.PLAY:
			draw_string(font, Vector2(24.0, 42.0), "SCORE  %d" % score, HORIZONTAL_ALIGNMENT_LEFT, -1.0, 28, C_TEXT)
			draw_string(font, Vector2(24.0, 74.0), "BEST  %d" % best, HORIZONTAL_ALIGNMENT_LEFT, -1.0, 20, Color(1.0, 1.0, 1.0, 0.6))
			_text_right(font, "LIVES  %d" % hearts, 28, VIEW_W - 24.0, 42.0, C_TEXT)
			_draw_alert_bar()
		State.TITLE:
			_text_center(font, "EGG HEIST", 76, Vector2(640.0, 250.0), C_TEXT)
			_text_center(font, "Steal the eggs. Freeze in the searchlight. Escape the chase.", 24, Vector2(640.0, 320.0), Color(0.85, 0.88, 1.0))
			_text_center(font, "Grab an egg from the nest, then carry it back to your basket.", 22, Vector2(640.0, 380.0), Color(0.85, 0.88, 1.0, 0.9))
			_text_center(font, "Move: WASD / arrows / hold-drag   ·   Stop moving to stay hidden", 20, Vector2(640.0, 420.0), Color(0.8, 0.82, 0.9, 0.8))
			_text_center(font, "SPACE or CLICK to start", 28, Vector2(640.0, 520.0), Color(1.0, 0.82, 0.29))
		State.GAMEOVER:
			draw_rect(Rect2(0.0, 0.0, VIEW_W, VIEW_H), Color(0.0, 0.0, 0.0, 0.45))
			_text_center(font, "GAME OVER", 64, Vector2(640.0, 260.0), C_TEXT)
			_text_center(font, "SCORE  %d" % score, 36, Vector2(640.0, 330.0), C_TEXT)
			_text_center(font, "BEST  %d" % best, 26, Vector2(640.0, 372.0), Color(1.0, 0.82, 0.29))
			_text_center(font, "SPACE or CLICK to restart", 24, Vector2(640.0, 440.0), Color(0.85, 0.88, 1.0))


func _draw_alert_bar() -> void:
	var bx := 440.0
	var bw := 400.0
	var by := 22.0
	var bh := 14.0
	draw_rect(Rect2(bx - 2.0, by - 2.0, bw + 4.0, bh + 4.0), Color(0.0, 0.0, 0.0, 0.5))
	var col := Color(1.0, 0.85, 0.3, 0.9)
	if alert > 0.6:
		col = Color(1.0, 0.4, 0.3, 0.95)
	draw_rect(Rect2(bx, by, bw * alert, bh), col)


func _text_center(font: Font, text: String, fs: int, center: Vector2, color: Color) -> void:
	var w: float = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs).x
	draw_string(font, Vector2(center.x - w / 2.0, center.y), text, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, color)


func _text_right(font: Font, text: String, fs: int, right_x: float, y: float, color: Color) -> void:
	var w: float = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs).x
	draw_string(font, Vector2(right_x - w, y), text, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, color)
