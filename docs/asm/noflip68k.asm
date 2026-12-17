; NOSE4Web's no flip passes for NHL 94 Genesis: a person's A with the puck (the flip, or dump: a lifted pass to a
; one-timer target) does nothing; the computer's flips (clearing the zone) are ordinary passes. The source of
; NO_FLIP_CODE in src/core/hacks.ts. Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis
; repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- noflip68k.asm,noflip68k.bin
; Reached by jsr from setpassmode's first instruction, move.w facedir(a3),(passdir).w ($BC06). doinput_ispc's A
; (a press let go, or held 15 frames) sets sflags5 bit 3, the flip, then goes to setpassmode (with bra or jsr);
; B (an ordinary pass) does not. For a person's carrier (pflags bit 3, pfjoycon) with the flip set, the flip is cleared
; and setpassmode left at once: no pass mode, the puck kept. A held, the line change box still opens (SetLCmode).
; The computer's flips go to dopass without setpassmode; dopass's bclr #3,(sflags5).w / beq.w .noot becomes
; bra.w ($BC84), so they are ordinary passes.

sflags5		equ	$FFFFC2F6	; bit 3: the flip
passdir		equ	$FFFFBEDC
facedir		equ	$54
pflags		equ	$62		; bit 3 pfjoycon (a person plays him)

		btst	#3,(sflags5).w
		beq.s	.go
		btst	#3,pflags(a3)
		beq.s	.go
		bclr	#3,(sflags5).w
		addq.l	#4,sp
		rts
.go		move.w	facedir(a3),(passdir).w
		rts
