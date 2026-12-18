; NOSE4Web's no flip passes for NHL 94 Genesis: a person's A with the puck (the flip, or dump: a lifted pass to a
; one-timer target) does nothing; the computer's flips (clearing the zone) are as before. The source of
; NO_FLIP_CODE in src/core/hacks.ts. Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis
; repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- noflip68k.asm,noflip68k.bin
; Reached by jsr from setpassmode's first instruction, move.w facedir(a3),(passdir).w ($BC06). doinput_ispc's A
; (a press let go, or held 15 frames) sets sflags5 bit 3, the flip, then goes to setpassmode (with bra or jsr);
; B (an ordinary pass) does not. For a person's carrier (pflags bit 3, pfjoycon) with the flip set, the flip is cleared
; and setpassmode left at once: no pass mode, the puck kept. A held, the line change box still opens (SetLCmode).
; A still held with its count at 0 goes there every frame (then SetLCmode); in the original game the puck was gone by
; then. So the pad's count (d4, from doinput) is set to $80: held, it counts down 128 frames (about 2 seconds) before
; the box can open again, so picking the A row with A held a few frames no longer brings the box straight back (Match
; Viewer, 2026-12-17). A new press of A sets the count to 15 as before.
; The computer's flips go to dopass without setpassmode, so they are as before. (The first version, 2026-12-17, also
; made dopass's beq.w .noot at $BC84 a bra.w: ordinary passes, but in a stale direction.)

aholdtimer	equ	$FFFFD41E	; A's hold count, a byte a pad (d4 0: the first, else the second)
sflags5		equ	$FFFFC2F6	; bit 3: the flip
passdir		equ	$FFFFBEDC
facedir		equ	$54
pflags		equ	$62		; bit 3 pfjoycon (a person plays him)

		btst	#3,(sflags5).w
		beq.s	.go
		btst	#3,pflags(a3)
		beq.s	.go
		bclr	#3,(sflags5).w
		tst.w	d4
		bne.s	.pad2
		move.b	#$80,(aholdtimer).w
		bra.s	.out
.pad2		move.b	#$80,(aholdtimer+1).w
.out		addq.l	#4,sp
		rts
.go		move.w	facedir(a3),(passdir).w
		rts
