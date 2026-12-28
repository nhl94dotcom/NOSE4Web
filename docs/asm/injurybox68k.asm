; NOSE4Web's injury box fix for NHL 94 Genesis. The source of INJURY_BOX_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- injurybox68k.asm,injurybox68k.bin
; Reached by jsr from CheckInjury's jmp ShowInjuryBox ($79F2), about 4 seconds after an injury. The injury box is 18 x 5
; tiles at column 11, row 3; the line change box of the team at the top of the screen is 9 wide from column 22, row 0 or
; 1. If that box is open, the injury box is drawn over it, and closing it (lcfound_close) erases the injury box's right
; end. (Opened after the injury box, it clears all of it first: box, $18A56.) So the top team's line change is ended
; here first: the box erased, the team and its skaters out of line change mode as lcfound leaves them, no line chosen.
; The face-off that follows opens the box again. The box of the team at the bottom does not touch it and stays.

tmstruct	equ	$C6CE
tmsize		equ	$364
tmsort		equ	$22
tmflags		equ	$30
tmflcm		equ	1
gmode		equ	$FFFFC2EA
gmdir		equ	1
pflags		equ	$62
pfjoycon	equ	3
pflags2		equ	$63
pf2lcm		equ	3
SCstruct	equ	$80
lcfound_close	equ	$BB36
ShowInjuryBox	equ	$1871C

		movem.l	d0-d2/a0-a4,-(sp)
		movea.w	#tmstruct,a2		;the home team is at the top with gmdir set
		btst	#gmdir,(gmode).w
		bne.s	.top
		lea	tmsize(a2),a2
.top
		bclr	#tmflcm,tmflags(a2)
		beq.s	.show
		movea.w	tmsort(a2),a0
		moveq	#5,d0
.player
		bclr	#pf2lcm,pflags2(a0)
		beq.s	.next
		bset	#pfjoycon,pflags(a0)
.next
		lea	SCstruct(a0),a0
		dbf	d0,.player
		jsr	(lcfound_close).l
.show
		movem.l	(sp)+,d0-d2/a0-a4
		addq.l	#4,sp			;the original was a jmp: drop the hook's return
		jmp	(ShowInjuryBox).l
