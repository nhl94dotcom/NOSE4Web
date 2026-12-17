; NOSE4Web's face-off freeze fix for NHL 94 Genesis. The source of FACEOFF_FREEZE_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- faceofffreeze68k.asm,faceofffreeze68k.bin
; Reached by jsr from assfaceoffpl's move.w SPAnum(a3),d0 / lsr.w #2,d0 ($CB84). assfaceoffpl sets the centre's big
; face-off picture (fofdata2, $BDA8; the visitors' +4) to this index + 1, +3 right-handed, before it starts the
; face-off stance. The face-off animations reach SPAnum 8 (index 2), so frames 1-6; FaceOffSprites has frames 0-11.
; The one-timer catch can leave a skater with SPAnum 24 on another animation, and on the glide updateanim walks it on
; (Match Viewer, 2026-12-17: 40, so frame 12, whose sprite count is 8190; checkfo then wrote sprites from $C018 over
; RAM and the game froze). An index over 2 (unsigned: a negative SPAnum too) is taken as 0: frame 1, or 4.

SPAnum		equ	$5A

		move.w	SPAnum(a3),d0
		lsr.w	#2,d0
		cmpi.w	#2,d0
		bls.s	.ok
		moveq	#0,d0
.ok
		rts
