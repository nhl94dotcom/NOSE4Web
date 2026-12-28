; NOSE4Web's playoff totals (NHL 94 Genesis, playoffTotals): Player Stats' extra pages (Giveaways, Takeaways, Blocked
; Shots, Fights, Time On Ice, those that are on) in Playoff Stats too, with totals over the playoff kept in the save
; memory. The source of PO_CODE in src/core/playofftotals.ts. Assembled with SNASM68k (assembler/Assembler.exe in the
; abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- playoffstats68k.asm,out.bin
;
; It takes the place of the pages' own code (playerstatspages.asm) at the time on ice hack's five places (TOI_HOOKS),
; for game stats as well, and has two places of its own. Entries (bra.w): +0 the column bounds, +4 the sort title,
; +8 the column headers, +C GetStatColumn, +$10 the row's number, +$14 the end of a period ($172A8), +$18 Playoff Stats
; ($944E). After the code the editor puts the ROM's pages: kinds (6 bytes: each page's kind in page order, $FF after
; the last), last (the last page's number), then a title for each page.
;
; The save memory: two slots of $140 bytes at save bytes $1C00 and $1D40 (free in the original, and in every ROM Match
; Viewer has). A slot: its tag (long), 4 bytes of 0, then 26 roster places of 12 bytes: giveaways, takeaways, blocked
; shots and fights (words), time on ice in seconds (long). The tag is a hash of the game's own packed playoff totals
; (outputbuffer +$4A, $98 bytes; in the save memory at $1F5C) as they are with those games in, so a slot belongs to one
; point of one playoff. The totals are written as a playoff game ends, to the slot that does not go with the saved
; playoff; the game saves the playoff itself a little later (EncodePW), and a reset before that leaves the saved
; playoff with its own slot. Every write is followed at once by the save memory's checksum, worked out from the
; changed bytes, and a slot has no tag while it is being written.

page		equ	$FFFFD5AC		; the sorted column (the page)
printx		equ	$FFFFB028
printa		equ	$FFFFB02C
gsp		equ	$FFFFC466		; the period, 4 game over
PenSumLength	equ	$FFFFC5DC		; bytes used in PenSum, 4 an entry: time, penalty (bit 7 visitors), pnum
home		equ	$FFFFC6CE		; the home team struct
tmsize		equ	$364
tmteam		equ	$28
statsbuffer	equ	$FFFFCD96		; free once AddPlayoffTeamStats has packed the totals
potreeteam	equ	$FFFFCEEE
potree		equ	$FFFFCEF4
OptPlayMode	equ	$FFFFD048		; 0 season, 1 continue, 2-3 new playoffs, 4 shootout
packed		equ	$FFFFD0DC		; the packed totals: outputbuffer ($D092) + $4A
counts		equ	$FFFFE810		; giveaways, takeaways (+$40), blocked shots (+$80): a byte a player, visitors +$20
strend		equ	$FFFFBFC2		; the end of PushTime's string
AddPOStats	equ	$182A2
StatsList	equ	$945C
WriteSRAM	equ	$1A1E4			; a0 from, d0 save byte, d1 bytes
ReadSRAM	equ	$1A244			; a0 to, d0 save byte, d1 bytes
PACKED_BYTES	equ	$98
SAVED		equ	$1F5C
SLOT_A		equ	$1C00
SLOT_B		equ	$1D40
CHECK		equ	$1FFE

start		bra.w	col
		bra.w	title
		bra.w	head
		bra.w	get
		bra.w	row
		bra.w	over
		bra.w	screen

col		cmpi.w	#-1,d0
		blt.s	colout
		cmp.w	last(pc),d0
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
		subq.w	#1,(printx).w
		lea	bracket(pc),a1
		moveq	#0,d0
		jmp	($13508).l
titledone	rts

; The column headers: d3 the column, a1 the game's own string, which the return passes over.
head		cmpi.w	#3,d3
		blt.s	headorig
		move.w	(page).w,d0
		subq.w	#5,d0
		blt.s	headorig
		move.l	a1,-(sp)
		lea	kinds(pc),a1
		move.b	(a1,d0.w),d0
		ext.w	d0
		cmpi.w	#1,d0
		bgt.s	headwide
		move.w	#$8000,(printa).w
		addq.w	#3,d0
		cmp.w	d3,d0
		bne.s	head1
		move.w	#$C000,(printa).w
head1		lea	gvhead(pc),a1
		cmpi.w	#4,d3
		bne.s	headprint
		lea	tkhead(pc),a1
headprint	jsr	($11A48).l
headdone	movea.l	(sp)+,a1
		adda.w	(a1),a1
		rts
headwide	cmpi.w	#3,d3
		bne.s	headdone
		move.w	#$C000,(printa).w
		subq.w	#2,d0
		mulu.w	#10,d0
		lea	widehead(pc),a1
		adda.w	d0,a1
		bra.s	headprint
headorig	jmp	($11A48).l

; GetStatColumn's: the player word is under the return address. Only the sort asks for a page's column past 4: in
; Playoff Stats the value goes back as a long, past the sort's ext.l d2.
get		move.w	d0,d2
		move.w	4(sp),d0
		move.l	(sp),2(sp)
		addq.l	#2,sp
		cmpi.w	#5,d1
		blt.s	getorig
		lea	kinds(pc),a1
		move.b	-5(a1,d1.w),d1
		ext.w	d1
		bsr.w	value
		bsr.w	most
		addq.l	#4,sp
		tst.w	d7
		beq.s	getdone
		addq.l	#2,(sp)
getdone		rts
getorig		cmp.w	d2,d0
		rts

; A game's time on ice is at most 99:59, as the time on ice page has it.
most		tst.w	d7
		bne.s	mostdone
		cmpi.l	#$176F,d2
		bls.s	mostdone
		move.l	#$176F,d2
mostdone	rts

row		cmpi.w	#3,d5
		blt.w	roworig
		move.w	(page).w,d1
		subq.w	#5,d1
		blt.w	roworig
		lea	kinds(pc),a1
		move.b	(a1,d1.w),d1
		ext.w	d1
		clr.w	d0
		move.b	(a4),d0
		cmpi.w	#1,d1
		bgt.s	rowwide
		move.w	d5,d1
		subq.w	#3,d1
		bsr.w	value
		move.w	d2,d0
		moveq	#4,d1
		jsr	($11D3A).l
		move.w	#$8000,(printa).w
		move.w	d5,d0
		addq.w	#2,d0
		cmp.w	(page).w,d0
		bne.s	rowprint
		bra.s	rowbright
rowwide		move.w	d1,-(sp)
		bsr.w	value
		bsr.w	most
		moveq	#4,d5
		cmpi.w	#4,(sp)+
		beq.s	rowtime
		move.w	d2,d0
		moveq	#4,d1
		jsr	($11D3A).l
		bra.s	rowbright
; A time, minutes:seconds, 8 wide.
rowtime		movea.w	#strend,a1
		moveq	#6,d1			; the characters left for the minutes, less 1
		divu.w	#60,d2
		move.l	d2,d0
		clr.w	d0
		swap	d0
		divu.w	#10,d0
		swap	d0
		addi.b	#$30,d0
		move.b	d0,-(a1)
		swap	d0
		addi.b	#$30,d0
		move.b	d0,-(a1)
		move.b	#$3A,-(a1)
		subq.w	#2,d1
rowtime1	andi.l	#$FFFF,d2
		divu.w	#10,d2
		swap	d2
		addi.b	#$30,d2
		move.b	d2,-(a1)
		swap	d2
		tst.w	d2
		beq.s	rowtime2
		dbf	d1,rowtime1
		bra.s	rowtime4
rowtime3	move.b	#$20,-(a1)
rowtime2	dbf	d1,rowtime3
rowtime4	move.w	#10,-(a1)
rowbright	move.w	#$C000,(printa).w
rowprint	jsr	($11BA4).l
		lea	empty(pc),a1
		rts
roworig		moveq	#4,d1
		jmp	($11D3A).l

; d2 (long) = kind d1 of player d0 of team a2: this game's (d7's low word 0), or the playoff's, from the slot in d7's
; high word (0 none). Uses d1, d3 and a1.
value		moveq	#0,d2
		tst.w	d7
		beq.s	valuegame
		cmpi.w	#26,d0
		bcc.s	valuedone
		move.l	d7,d3
		swap	d3
		tst.w	d3
		beq.s	valuedone
		movem.l	d0/a0,-(sp)
		clr.l	-(sp)
		mulu.w	#12,d0
		add.w	d3,d0
		addq.w	#8,d0
		add.w	d1,d1
		add.w	d1,d0
		lea	2(sp),a0
		moveq	#2,d3
		cmpi.w	#8,d1
		bne.s	value1
		movea.l	sp,a0
		moveq	#4,d3
value1		move.l	d3,d1
		jsr	(ReadSRAM).l
		move.l	(sp)+,d2
		movem.l	(sp)+,d0/a0
valuedone	rts
valuegame	cmpi.w	#3,d1
		beq.s	valuefights
		bgt.s	valuetime
		lsl.w	#6,d1
		movea.w	#counts,a1
		adda.w	d1,a1
		cmpa.w	#home,a2
		beq.s	value2
		lea	$20(a1),a1
value2		move.b	(a1,d0.w),d2
		rts
valuetime	move.w	d0,d1
		add.w	d1,d1
		addi.w	#$136,d1
		move.w	(a2,d1.w),d2
		rts
; Fighting majors in the Penalty Summary log: Fighting $26 and Fighting * $28.
valuefights	move.l	d4,-(sp)
		moveq	#0,d4
		cmpa.w	#home,a2
		beq.s	fights1
		moveq	#-$80,d4
fights1		movea.w	#PenSumLength,a1
		move.w	(a1)+,d3
		bra.s	fights4
fights2		cmp.b	3(a1),d0
		bne.s	fights3
		move.b	2(a1),d1
		eor.b	d4,d1
		cmpi.b	#$26,d1
		beq.s	fights5
		cmpi.b	#$28,d1
		bne.s	fights3
fights5		addq.w	#1,d2
fights3		addq.l	#4,a1
fights4		subq.w	#4,d3
		bcc.s	fights2
		move.l	(sp)+,d4
		rts

; Playoff Stats: d7 = 1 as the game has it, the slot of the totals on show in its high word.
screen		movea.w	#packed,a0
		bsr.w	hash
		bsr.w	find
		move.w	d0,d7
		swap	d7
		move.w	#1,d7
		jmp	(StatsList).l

; The end of a period: at the end of the game the game's own totals, then ours.
over		cmpi.w	#4,(gsp).w
		bne.w	overdone
		jsr	(AddPOStats).l
		move.w	(OptPlayMode).w,d0
		beq.w	overdone
		cmpi.w	#4,d0
		bcc.w	overdone
		movem.l	d0-d7/a0-a6,-(sp)
; The slot that goes with the saved playoff (a4, 0 none): kept as it is.
		movea.w	#statsbuffer,a0
		move.l	#SAVED,d0
		move.l	#PACKED_BYTES,d1
		jsr	(ReadSRAM).l
		bsr.w	hash
		move.l	d0,d4			; the saved playoff's tag
		bsr.w	find
		movea.w	d0,a4
		movea.w	#SLOT_A,a5		; the slot to write
		cmpa.w	a5,a4
		bne.s	over1
		movea.w	#SLOT_B,a5
over1		movea.w	a4,a3			; the totals to add to: none for a new playoff
		cmpi.w	#1,(OptPlayMode).w
		beq.s	over2
		suba.l	a3,a3
over2		movea.w	#packed,a0
		bsr.w	hash
		move.l	d0,d5			; the tag with this game in
		movea.w	#home,a2
		movea.w	#potree,a0
		move.w	(potreeteam).w,d0
		move.b	(a0,d0.w),d0
		ext.w	d0
		cmp.w	tmteam(a2),d0
		beq.s	over3
		lea	tmsize(a2),a2
over3		clr.l	-(sp)
		clr.l	-(sp)
		movea.l	sp,a0
		move.l	a5,d0
		moveq	#8,d1
		bsr.w	put
		addq.l	#8,sp
		lea	-12(sp),sp
		moveq	#0,d6			; the player
		moveq	#0,d7			; value: this game's
over4		movea.l	sp,a0
		clr.l	(a0)
		clr.l	4(a0)
		clr.l	8(a0)
		move.l	a3,d0
		beq.s	over5
		bsr.w	place
		jsr	(ReadSRAM).l
over5		lea	kinds(pc),a6
over6		move.b	(a6)+,d1
		bmi.s	over8
		ext.w	d1
		move.w	d1,-(sp)
		move.w	d6,d0
		bsr.w	value
		move.w	(sp)+,d1
		cmpi.w	#4,d1
		beq.s	over7
		add.w	d1,d1
		add.w	d2,(sp,d1.w)
		bra.s	over6
over7		add.l	d2,8(sp)
		bra.s	over6
over8		movea.l	sp,a0
		move.l	a5,d0
		bsr.w	place
		bsr.w	put
		addq.w	#1,d6
		cmpi.w	#26,d6
		bcs.s	over4
		lea	12(sp),sp
; A game that left the game's own totals as they were: its slot takes over from the one before.
		cmp.l	d4,d5
		bne.s	over9
		move.l	a4,d0
		beq.s	over9
		clr.l	-(sp)
		movea.l	sp,a0
		moveq	#4,d1
		bsr.s	put
		addq.l	#4,sp
over9		move.l	d5,-(sp)
		movea.l	sp,a0
		move.l	a5,d0
		moveq	#4,d1
		bsr.s	put
		addq.l	#4,sp
		movem.l	(sp)+,d0-d7/a0-a6
overdone	rts

; d0, d1 = the save byte and length of player d6's totals in slot d0.
place		move.w	d6,d1
		mulu.w	#12,d1
		add.w	d1,d0
		addq.w	#8,d0
		moveq	#12,d1
		rts

; Writes d1 bytes (12 at most) from a0 to save byte d0 (word), and the checksum at once after them.
put		movem.l	d0-d4/a0-a1,-(sp)
		andi.l	#$FFFF,d0
		lea	-16(sp),sp
		movea.l	a0,a1
		move.l	d0,d3
		move.l	d1,d4
		movea.l	sp,a0
		jsr	(ReadSRAM).l
		moveq	#0,d2
		subq.w	#1,d1
put1		add.b	(a1)+,d2
		sub.b	(a0)+,d2
		dbf	d1,put1
		lea	12(sp),a0
		move.l	#CHECK+1,d0
		moveq	#1,d1
		jsr	(ReadSRAM).l
		add.b	(a0),d2
		move.b	d2,1(a0)
		not.b	d2
		move.b	d2,(a0)
		movea.l	a1,a0
		suba.l	d4,a0
		move.l	d3,d0
		move.l	d4,d1
		jsr	(WriteSRAM).l
		lea	12(sp),a0
		move.l	#CHECK,d0
		moveq	#2,d1
		jsr	(WriteSRAM).l
		lea	16(sp),sp
		movem.l	(sp)+,d0-d4/a0-a1
		rts

; d0 = the tag of the packed totals at a0 (never 0). Uses a0 and d1.
hash		move.l	#$504F5431,d0
		moveq	#PACKED_BYTES/4-1,d1
hash1		rol.l	#5,d0
		add.l	(a0)+,d0
		dbf	d1,hash1
		bset	#0,d0
		rts

; d0 = the slot with tag d0, or 0.
find		movem.l	d1-d2/a0,-(sp)
		move.l	d0,d2
		subq.l	#4,sp
		movea.l	sp,a0
		moveq	#4,d1
		move.l	#SLOT_A,d0
		jsr	(ReadSRAM).l
		cmp.l	(sp),d2
		beq.s	find1
		move.l	#SLOT_B,d0
		jsr	(ReadSRAM).l
		cmp.l	(sp),d2
		beq.s	find1
		moveq	#0,d0
find1		addq.l	#4,sp
		movem.l	(sp)+,d1-d2/a0
		rts

empty		dc.w	2
bracket		dc.w	4,$005D
gvhead		dc.w	6
		dc.b	'  GV'
tkhead		dc.w	6
		dc.b	'  TK'
widehead	dc.w	10
		dc.b	' BLK    '
		dc.w	10
		dc.b	' FGT    '
		dc.w	10
		dc.b	'     TOI'
; From here on the editor's: a ROM's own pages.
kinds		dc.b	0,1,2,3,4,$FF
last		dc.w	9
titles
