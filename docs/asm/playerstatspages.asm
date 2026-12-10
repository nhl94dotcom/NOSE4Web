; NOSE4Web's Player Stats pages (NHL 94 Genesis, game stats only): Giveaways and Takeaways (GV), Blocked Shots
; (BLK), Fights (FGT) and Time On Ice (TOI), any mix but TOI alone (the time on ice hack's own code). The source of
; GP_CODES in src/core/hacks.ts: it gives the codes without fights byte for byte (2026-12-10).
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository), for each mix:
;   Assembler.exe /p /o l. /o op- /o os- /o ow- /e GV=1 /e BLK=1 /e FGT=1 /e TOI=1 playerstatspages.asm,out.bin
; Five entries (bra.w), reached by jsr from the time on ice hack's five places (TOI_HOOKS): +0 the column bounds,
; +4 the sort title, +8 the column headers, +C GetStatColumn, +$10 the row's number. The pages, numbered as the
; sorted column ($D5AC): 0-4 the game's, then Giveaways and Takeaways, Blocked Shots, Fights, Time On Ice.

page		equ	$FFFFD5AC		; the sorted column (the page)
printx		equ	$FFFFB028
printa		equ	$FFFFB02C
PenSumLength	equ	$FFFFC5DC		; bytes used in PenSum, 4 an entry: time, penalty (bit 7 visitors), pnum
home		equ	$FFFFC6CE		; the home team struct

P_BLK		equ	5+2*GV
P_FGT		equ	P_BLK+BLK
P_TOI		equ	P_FGT+FGT
P_LAST		equ	P_TOI+TOI-1

		bra.w	col
		bra.w	title
		bra.w	head
		bra.w	get
		bra.w	row

col		cmpi.w	#-1,d0
		blt.s	colout
		tst.w	d7
		bne.s	colplay
		cmpi.w	#P_LAST,d0
		bgt.s	colout
		rts
colplay		cmpi.w	#4,d0
		bgt.s	colout
		rts
colout		addq.l	#4,sp
		jmp	($954C).l

title		move.w	(page).w,d0
		cmpi.w	#5,d0
		blt.s	titleorig
		lea	titles(pc),a1
		subq.w	#5,d0
		jmp	($13508).l
titleorig	lea	($9942).l,a1
		addq.w	#1,d0
		jsr	($13508).l
		cmpi.w	#4,(page).w
		bne.s	titledone
		tst.w	d7
		bne.s	titledone
		subq.w	#1,(printx).w
		lea	bracket(pc),a1
		moveq	#0,d0
		jmp	($13508).l
titledone	rts

head		cmpi.w	#5,(page).w
		blt.s	headorig
		cmpi.w	#3,d3
		blt.s	headorig
	if TOI
		cmpi.w	#P_TOI,(page).w
		beq.s	headtoi
	endif
	if BLK
		cmpi.w	#P_BLK,(page).w
		beq.w	headblk
	endif
	if FGT
		cmpi.w	#P_FGT,(page).w
		beq.w	headfgt
	endif
	if GV
		move.l	a1,-(sp)
		lea	gvhead(pc),a1
		cmpi.w	#4,d3
		bne.s	headgv1
		lea	tkhead(pc),a1
headgv1		move.w	#$8000,(printa).w
		move.w	(page).w,d0
		subq.w	#2,d0
		cmp.w	d3,d0
		bne.s	headgv2
		move.w	#$C000,(printa).w
headgv2		jsr	($11A48).l
		movea.l	(sp)+,a1
		adda.w	(a1),a1
		rts
	endif
	if TOI
headtoi		cmpi.w	#3,d3
		bne.s	headtoi1
		move.w	#$C000,(printa).w
		move.l	a1,-(sp)
		lea	toihead(pc),a1
		jsr	($11A48).l
		movea.l	(sp)+,a1
headtoi1	adda.w	(a1),a1
		rts
	endif
headorig	jmp	($11A48).l

get		move.w	d0,d2
		move.w	4(sp),d0
		move.l	(sp),2(sp)
		addq.l	#2,sp
		cmpi.w	#5,d1
		blt.s	getorig
	if TOI
		cmpi.w	#P_TOI,d1
		beq.s	gettoi
	endif
	if BLK
		cmpi.w	#P_BLK,d1
		beq.w	getblk
	endif
	if FGT
		cmpi.w	#P_FGT,d1
		beq.w	getfgt
	endif
	if GV
		movea.w	#$E810,a1
		cmpi.w	#6,d1
		bne.s	getgv1
		lea	$40(a1),a1
getgv1		cmpa.w	#home,a2
		beq.s	getgv2
		lea	$20(a1),a1
getgv2		clr.w	d2
		move.b	(a1,d0.w),d2
		addq.l	#4,sp
		rts
	endif
	if TOI
gettoi		move.w	d0,d2
		add.w	d2,d2
		addi.w	#$136,d2
		move.w	(a2,d2.w),d2
		cmpi.w	#$176F,d2
		bls.s	gettoi1
		move.w	#$176F,d2
gettoi1		addq.l	#4,sp
		rts
	endif
getorig		cmp.w	d2,d0
		rts

row		cmpi.w	#5,(page).w
	if GV&FGT&TOI
		blt.w	roworig
		cmpi.w	#3,d5
		blt.w	roworig
	else
		blt.s	roworig
		cmpi.w	#3,d5
		blt.s	roworig
	endif
	if TOI
		cmpi.w	#P_TOI,(page).w
		beq.s	rowtoi
	endif
	if BLK
		cmpi.w	#P_BLK,(page).w
		beq.w	rowblk
	endif
	if FGT
		cmpi.w	#P_FGT,(page).w
		beq.w	rowfgt
	endif
	if GV
		clr.w	d0
		move.b	(a4),d0
		move.w	d5,d1
		addq.w	#2,d1
		jsr	($9872).l
		move.w	d2,d0
		moveq	#4,d1
		jsr	($11D3A).l
		move.w	#$8000,(printa).w
		move.w	d5,d0
		addq.w	#2,d0
		cmp.w	(page).w,d0
		bne.s	rowgv1
		move.w	#$C000,(printa).w
rowgv1		jsr	($11BA4).l
		lea	empty(pc),a1
		rts
	endif
	if TOI
rowtoi		clr.w	d0
		move.b	(a4),d0
		moveq	#P_TOI,d1
		jsr	($9872).l
		move.w	d2,d0
		jsr	($11CA2).l
		addq.w	#3,(printx).w
		move.w	#$C000,(printa).w
		jsr	($11BA4).l
		lea	empty(pc),a1
		moveq	#4,d5
		rts
	endif
roworig		moveq	#4,d1
		jmp	($11D3A).l

	if BLK
headblk		cmpi.w	#3,d3
		bne.s	headblk1
		move.w	#$C000,(printa).w
		move.l	a1,-(sp)
		lea	blkhead(pc),a1
		jsr	($11A48).l
		movea.l	(sp)+,a1
headblk1	adda.w	(a1),a1
		rts
getblk		movea.w	#$E890,a1
		cmpa.w	#home,a2
		beq.s	getblk1
		lea	$20(a1),a1
getblk1		clr.w	d2
		move.b	(a1,d0.w),d2
		addq.l	#4,sp
		rts
rowblk		clr.w	d0
		move.b	(a4),d0
		moveq	#P_BLK,d1
		jsr	($9872).l
		move.w	d2,d0
		moveq	#4,d1
		jsr	($11D3A).l
		move.w	#$C000,(printa).w
		jsr	($11BA4).l
		lea	empty(pc),a1
		moveq	#4,d5
		rts
	endif

	if FGT
; Fights: each player's fighting majors in the Penalty Summary log (Fighting $26 and Fighting * $28, the one a
; fight's winner gets), counted when shown. d0 the player (pnum), a2 their team; d1, d3 and a1 are free here, as
; in the game's GetStatColumn; d4 (the sort's best so far) is kept.
headfgt		cmpi.w	#3,d3
		bne.s	headfgt1
		move.w	#$C000,(printa).w
		move.l	a1,-(sp)
		lea	fgthead(pc),a1
		jsr	($11A48).l
		movea.l	(sp)+,a1
headfgt1	adda.w	(a1),a1
		rts
getfgt		move.l	d4,-(sp)
		moveq	#0,d4
		cmpa.w	#home,a2
		beq.s	getfgt1
		moveq	#-$80,d4
getfgt1		clr.w	d2
		movea.w	#PenSumLength,a1
		move.w	(a1)+,d3
		bra.s	getfgt4
getfgt2		cmp.b	3(a1),d0
		bne.s	getfgt3
		move.b	2(a1),d1
		eor.b	d4,d1
		cmpi.b	#$26,d1
		beq.s	getfgt5
		cmpi.b	#$28,d1
		bne.s	getfgt3
getfgt5		addq.w	#1,d2
getfgt3		addq.l	#4,a1
getfgt4		subq.w	#4,d3
		bcc.s	getfgt2
		move.l	(sp)+,d4
		addq.l	#4,sp
		rts
rowfgt		clr.w	d0
		move.b	(a4),d0
		moveq	#P_FGT,d1
		jsr	($9872).l
		move.w	d2,d0
		moveq	#4,d1
		jsr	($11D3A).l
		move.w	#$C000,(printa).w
		jsr	($11BA4).l
		lea	empty(pc),a1
		moveq	#4,d5
		rts
	endif

empty		dc.w	2
bracket		dc.w	4,$005D
	if GV
gvhead		dc.w	6
		dc.b	'  GV'
tkhead		dc.w	6
		dc.b	'  TK'
	endif
	if TOI
toihead		dc.w	$A
		dc.b	'     TOI'
	endif
	if BLK
blkhead		dc.w	$A
		dc.b	' BLK    '
	endif
	if FGT
fgthead		dc.w	$A
		dc.b	' FGT    '
	endif
titles
	if GV
		dc.w	$16
		dc.b	'[    Giveaways     ]'
		dc.w	$16
	if BLK|FGT|TOI
		dc.b	'[    Takeaways     ]'
	else
		dc.b	'[    Takeaways      '
	endif
	endif
	if BLK
		dc.w	$16
	if FGT|TOI
		dc.b	'[  Blocked Shots   ]'
	else
		dc.b	'[  Blocked Shots    '
	endif
	endif
	if FGT
		dc.w	$16
	if TOI
		dc.b	'[      Fights      ]'
	else
		dc.b	'[      Fights       '
	endif
	endif
	if TOI
		dc.w	$16
		dc.b	'[    Time On Ice    '
	endif
