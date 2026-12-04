// Verified OCR errata for maurymarkowitz/101-BASIC-Computer-Games (March 1975 DEC edition).
// vendor/101-basic-games/ stays untouched; these clean line-level corrections fix confirmed
// OCR / margin-clipping typos when bundling into public/games/.

export const OCR_ERRATA = {
  'blkjak.bas': [
    { from: '768 GOSUB 730', to: '768 GOSUB 780', note: 'OCR 730 for 780 (deal card subroutine)' },
  ],
  'bomber.bas': [
    {
      from: '325 PRINT "DIRECT HIT!!!!  "INT(100*RND("KILLED!! MISSION SUCCESSFUL."\\GOTO 390',
      to: '325 PRINT "DIRECT HIT!!!!  "INT(100*RND);"KILLED!! MISSION SUCCESSFUL."\\GOTO 390',
      note: 'Missing ) after RND in OCR',
    },
  ],
  'bounce.bas': [
    { from: '125 PRINT "TIME INCREMENT (SEC)";', to: '135 PRINT "TIME INCREMENT (SEC)";', note: 'OCR line 125 between 134 and 136; target of GOTO 135' },
  ],
  'boxing.bas': [
    { from: '981 PRINT J$ "  IS KNOCKED COLD', to: '980 PRINT J$ "  IS KNOCKED COLD', note: 'OCR 981 for 980 (target of line 420)' },
  ],
  'buzzwd.bas': [
    { from: '1082 PRINT" CAPABILITY"', to: '1080 PRINT" CAPABILITY"', note: 'OCR 1082 for 1080 (target of line 560)' },
  ],
  'calndr.bas': [
    { from: '180 FOR I=1 TO 12', to: '180 FOR N=1 TO 12', note: 'OCR loop variable I for N (closed by 590 NEXT N)' },
  ],
  'checkr.bas': [
    { from: '4300 FOR A=-1T01 STEP 2', to: '4300 FOR A=-1 TO 1 STEP 2', note: 'OCR T0 for TO' },
    { from: '6600 FOR A=-1T01 STEP 2', to: '6600 FOR A=-1 TO 1 STEP 2', note: 'OCR T0 for TO' },
    { from: '6700 FOR B=-1T01 STEP 2', to: '6700 FOR B=-1 TO 1 STEP 2', note: 'OCR T0 for TO' },
    { from: '10300 FOR C=-1T01 STEP 2', to: '10300 FOR C=-1 TO 1 STEP 2', note: 'OCR T0 for TO' },
    { from: '11500 FOR J=10T0-10 STEP -1', to: '11500 FOR J=10 TO -10 STEP -1', note: 'OCR T0 for TO' },
    { from: '11600 FOR F=1TOP', to: '11600 FOR F=1 TO P', note: 'Clear spacing in FOR header' },
    { from: '14200 FOR Y=8T01 STEP -1', to: '14200 FOR Y=8 TO 1 STEP -1', note: 'OCR T0 for TO' },
    { from: '14300 FOR X=1T08', to: '14300 FOR X=1 TO 8', note: 'OCR T0 for TO' },
    { from: '18300 FOR X=8T08', to: '18300 FOR X=8 TO 8', note: 'OCR T0 for TO' },
    { from: '18400 FOR Y=8T08', to: '18400 FOR Y=8 TO 8', note: 'OCR T0 for TO' },
  ],
  'digits.bas': [
    { from: '710 IF S>S1 THEN 760', to: '710 IF S>S1 THEN 770', note: 'OCR 760 for 770' },
    { from: '730 IF RND<.5 THEN 760', to: '730 IF RND<.5 THEN 770', note: 'OCR 760 for 770' },
    { from: '940 IF X<10 THEN 1110', to: '940 IF X<10 THEN 1010', note: 'OCR 1110 for 1010' },
  ],
  'dogs.bas': [
    { from: '360 NEXT J3', to: '360 NEXT I3', note: 'OCR J3 for I3 (loop 345 FOR I3)' },
    { from: '1020 GOTO 1285', to: '1020 GOTO 1085', note: 'OCR 1285 for 1085' },
  ],
  'even1.bas': [
    { from: '3 IF A$="NO" THEN 19', to: '3 IF A$="NO" THEN 20', note: 'OCR 19 for 20 (DIM line)' },
  ],
  'fotbal.bas': [
    { from: '520 PRINT C(10+L;,TAB(6);"WISHBONE OPTION"', to: '520 PRINT C(10+L);TAB(6);"WISHBONE OPTION"', note: 'OCR ; for )' },
    { from: '1110 IF Y(T)*P>=X(T) THEN 1330', to: '1110 IF Y(T)*P>=X(T) THEN 1320', note: 'OCR 1330 for 1320 (touchdown)' },
  ],
  'furs.bas': [
    { from: '1176 LET B1=INT((.2*RND(0)+.75)*10^2+.5)/0^2', to: '1176 LET B1=INT((.2*RND(0)+.75)*10^2+.5)/10^2', note: 'OCR 0^2 for 10^2' },
    { from: '1177 LET D1=INT((.2*RND(0)+.80)*10^2+.5)/0^2', to: '1177 LET D1=INT((.2*RND(0)+.80)*10^2+.5)/10^2', note: 'OCR 0^2 for 10^2' },
    { from: '180 PRINT "SUPPLIES AT FORT HOCHELAGA COST $150.00"', to: '1180 PRINT "SUPPLIES AT FORT HOCHELAGA COST $150.00"', note: 'Missing leading 1 in 1180' },
    { from: '181 PRINT "YOUR TRAVEL EXPENSES TO HOCHELAGA WERE $10.00"', to: '1181 PRINT "YOUR TRAVEL EXPENSES TO HOCHELAGA WERE $10.00"', note: 'Missing leading 1 in 1181' },
    { from: '1209 LET P=INT(10*RND(O0))+1', to: '1209 LET P=INT(10*RND(0))+1', note: 'OCR O0 for 0' },
    { from: '1425 GO TO 508', to: '1425 GO TO 506', note: 'OCR 508 for 506' },
  ],
  'guess.bas': [
    { from: '13 INP N', to: '20 INP N', note: 'Restore original line numbering after OCR sequential renumbering' },
    { from: '14 IF N>0 THEN 25', to: '21 IF N>0 THEN 25', note: 'Restore original line numbering' },
    { from: '15 GOSUB70', to: '22 GOSUB70', note: 'Restore original line numbering' },
    { from: '16 GOTO1', to: '23 GOTO1', note: 'Restore original line numbering' },
    { from: '17 IF N=M THEN 50', to: '25 IF N=M THEN 50', note: 'Restore original line numbering' },
    { from: '18 G=G+1', to: '26 G=G+1', note: 'Restore original line numbering' },
    { from: '19 IF N>M THEN 40', to: '28 IF N>M THEN 40', note: 'Restore original line numbering' },
    { from: '20 PRI "TOO LOW.  GUESS AGAIN."', to: '30 PRI "TOO LOW.  GUESS AGAIN."', note: 'Restore original line numbering' },
    { from: '21 GOTO 20', to: '32 GOTO 20', note: 'Restore original line numbering' },
    { from: '22 PRI "TOO HIGH.   GUESS AGAIN."', to: '40 PRI "TOO HIGH.   GUESS AGAIN."', note: 'Restore original line numbering' },
    { from: '23 GOTO 20', to: '42 GOTO 20', note: 'Restore original line numbering' },
    { from: '24 PRI "THAT\'S IT!   YOU GOT IT IN"G"TRIES."', to: '50 PRI "THAT\'S IT!   YOU GOT IT IN"G"TRIES."', note: 'Restore original line numbering' },
    { from: '25 IF G<L1 THEN 58', to: '52 IF G<L1 THEN 58', note: 'Restore original line numbering' },
    { from: '26 IF G=L1 THEN 60', to: '55 IF G=L1 THEN 60', note: 'Restore original line numbering' },
    { from: '27 PRI "YOU SHOULD HAVE BEEN ABLE TO GET IT IN ONLY"L1"."', to: '56 PRI "YOU SHOULD HAVE BEEN ABLE TO GET IT IN ONLY"L1"."', note: 'Restore original line numbering' },
    { from: '28 GOT 65', to: '57 GOT 65', note: 'Restore original line numbering' },
    { from: '29 PRI"VERY ";', to: '58 PRI"VERY ";', note: 'Restore original line numbering' },
    { from: '30 PRI"GOOD."', to: '60 PRI"GOOD."', note: 'Restore original line numbering' },
    { from: '31 GOSUB70', to: '65 GOSUB70', note: 'Restore original line numbering' },
    { from: '32 GOTO10', to: '67 GOTO10', note: 'Restore original line numbering' },
    { from: '33 FOR H=1 TO 5', to: '70 FOR H=1 TO 5', note: 'Restore original line numbering' },
    { from: '34 PRI', to: '72 PRI', note: 'Restore original line numbering' },
    { from: '35 NEXT H', to: '74 NEXT H', note: 'Restore original line numbering' },
    { from: '36 RETURN', to: '76 RETURN', note: 'Restore original line numbering' },
  ],
  'gunner.bas': [
    { from: '510 FOR N=1 TO 10\\PRINT CHR$(7)\\NEXT N', to: '600 FOR N=1 TO 10\\PRINT CHR$(7)\\NEXT N', note: 'OCR 510 for 600 (bell subroutine)' },
    { from: '520 RETURN', to: '610 RETURN', note: 'OCR 520 for 610' },
  ],
  'hex.bas': [
    { from: '105 DEF FNN$(X%): X$=NUM$(X$): FNN$=MID(X$,2%,LEN(X$)-2): FNEND', to: '105 DEF FNN$(X%): X$=NUM$(X%): FNN$=MID(X$,2%,LEN(X$)-2): FNEND', note: 'OCR X$ for X%' },
    { from: 'IF INSTR(1%,M$,FNN(A$)+FNN(B%))=0% THEN', to: 'IF INSTR(1%,M$,FNN$(A%)+FNN$(B%))=0% THEN', note: 'OCR FNN/A$ for FNN$/A%' },
    { from: '230 P$=FNC$(FNC$(P$,A$,"-"),B%,"O"):', to: '230 P$=FNC$(FNC$(P$,A%,"-"),B%,"O"):', note: 'OCR A$ for A%' },
    { from: '310 FOR C%=1% TO Q%: C%=PS(C%): IF VAL(LEFT(C$,1%))=P% AND', to: '310 FOR C%=1% TO Q%: C$=P$(C%): IF VAL(LEFT(C$,1%))=P% AND', note: 'OCR C%=PS(C%) for C$=P$(C%)' },
    { from: '320 NEXT C: Q$="*": D%=1%: GOSUB 2000: C%=Q%:', to: '320 NEXT C%: Q$="*": D%=1%: GOSUB 2000: C%=Q%:', note: 'Missing % on NEXT C%' },
    { from: 'IF RND>.33333333 AND MS<>"" THEN 410', to: 'IF RND>.33333333 AND M$<>"" THEN 410', note: 'OCR MS for M$' },
    { from: '420 K%=C%: A%=VAL(LEFT(K$,1%)): B$=VAL(RIGHT(K$,2%)):', to: '420 K%=C%: A%=VAL(LEFT(K$,1%)): B%=VAL(RIGHT(K$,2%)):', note: 'OCR B$ for B%' },
    { from: '500 W2%=W2%+1%: I%=INSTR(11%,P$(K%),K%):', to: '500 W2%=W2%+1%: I%=INSTR(11%,P$(K%),K$):', note: 'OCR K% for K$' },
    { from: '2070 NEXT J%: IF D%=1% AND MS$>"" THEN Q%=Q%+1%: P$(Q%)=FNN$(P$)+P$+M$', to: '2050 NEXT J%: IF D%=1% AND M$>"" THEN Q%=Q%+1%: P$(Q%)=FNN$(P%)+P$+M$', note: 'OCR 2070 for 2050, MS$ for M$, P$ for P%' },
    { from: '2080 RETURN', to: '2060 RETURN', note: 'Align return line' },
  ],
  'hi-q.bas': [
    { from: '1618 RESTORE\\GOTO 25', to: '1618 RESTORE\\GOTO 28', note: 'OCR 25 for 28 (setup board)' },
  ],
  'hmrabi.bas': [
    { from: '450 IF INT(D/2)<S THEN 455', to: '450 IF INT(D/2)<=S THEN 458', note: 'OCR 455 for 458 (sufficient seed)' },
  ],
  'horses.bas': [
    { from: '5 PRINT "POST 2\\35"', to: '5 REM', note: 'Duplicate OCR artifact of line 4 POST2:35' },
    { from: '13 PRINT"ENTER HORSE(1=8);TO WIN,PLACE,SHOW(1,2,3);AND THE WAGER."', to: '13 PRINT"ENTER HORSE(1-8);TO WIN,PLACE,SHOW(1,2,3);AND THE WAGER."', note: 'OCR = for - in 1-8' },
    { from: '14 PRINT "AND 0 FOR NO MORE BETTING OR 1 OR MORE BETTING."', to: '14 PRINT "AND 0 FOR NO MORE BETTING OR 1 FOR MORE BETTING."', note: 'OCR OR for FOR' },
    { from: '25 IF U(S)<0 THEN 26', to: '25 IF U(S)>=1 THEN 28', note: 'Branch over line 26 error on valid WIN/PLACE/SHOW (1-3)' },
    { from: '106 FOR J=1 TO 3', to: '106 FOR J=I TO 3', note: 'OCR 1 for I (2nd pays Place/Show, 3rd pays Show)' },
    { from: '114 PRINT (P(L)/(10^M))', to: '115 REM', note: 'Remove bogus duplicate line 114 that overwrote digit calculation' },
    { from: '118 PRINT CHR$(48+P+B)', to: '118 PRINT CHR$(48+P+B);', note: 'Missing semicolon in digit-by-digit payout print' },
    { from: '234 PRINT "COALTOWN   "k', to: '234 PRINT "COALTOWN   ";', note: 'OCR k for ; (printed 0 and newline before 30 :1)' },
  ],
  'life.bas': [
    { from: '3 X1%=1,Y1%=1: X2%=24%: Y2%=70%', to: '3 X1%=1:Y1%=1: X2%=24%: Y2%=70%', note: 'OCR comma for colon in X1%=1:Y1%=1' },
    { from: '10 DIM AX(24%,70%),B$(24%)', to: '10 DIM A%(24%,70%),B$(24%)', note: 'OCR AX for A%' },
    { from: '160 IF MID$(B$(X%),Y%,1)<>" " THEN A%(X1%+XX%,Y1%+YY%)=1:P%=P%+1', to: '160 IF MID$(B$(X%),Y%,1)<>" " THEN A%(X1%+X%,Y1%+Y%)=1:P%=P%+1', note: 'OCR XX%/YY% for X%/Y%' },
    { from: '215 X3%=24%:Y3%=70%:X4,Y4%=1:P%=0%', to: '215 X3%=24%:Y3%=70%:X4%,Y4%=1:P%=0%', note: 'Missing % on X4%' },
    { from: '253 IF AX(X%,Y%)=2% THEN A%(X%,Y%)=0%:GO TO 270', to: '253 IF A%(X%,Y%)=2% THEN A%(X%,Y%)=0%:GO TO 270', note: 'OCR AX for A%' },
    { from: '256 IF AX(X%,Y%)=3% THEN A%(X%,Y%)=1:GO TO 261', to: '256 IF A%(X%,Y%)=3% THEN A%(X%,Y%)=1:GO TO 261', note: 'OCR AX for A%' },
    { from: '260 IF AX(X%,Y%)<>1 THEN 270', to: '260 IF A%(X%,Y%)<>1 THEN 270', note: 'OCR AX for A%' },
    { from: '299 X1%=X3%:Y1%=X4%:Y1%=Y3%:Y2%=Y4%', to: '299 X1%=X3%:X2%=X4%:Y1%=Y3%:Y2%=Y4%', note: 'OCR Y1%=X4% for X2%=X4%' },
    { from: '550 IF A%(I%,J%)=1% OR AX(I%,J%)=2% THEN C%=C%+1%', to: '550 IF A%(I%,J%)=1% OR A%(I%,J%)=2% THEN C%=C%+1%', note: 'OCR AX for A%' },
    { from: '580 IF AX(X%,Y%)=0% THEN 610', to: '580 IF A%(X%,Y%)=0% THEN 610', note: 'OCR AX for A%' },
  ],
  'life2.bas': [
    { from: '519 FORB=1T02:LETP1=3:IFB=2THENLET P1=30', to: '519 FOR B=1 TO 2:LETP1=3:IFB=2THENLET P1=30', note: 'OCR T02 for TO 2' },
    { from: '535 FORK1=1T03:GOSUB700', to: '535 FOR K1=1 TO 3:GOSUB700', note: 'OCR T03 for TO 3' },
  ],
  'mnoply.bas': [
    { from: '200 PRINT: PRINT "**"NS(2)"\'S TURN**********":', to: '200 PRINT: PRINT "**"N$(2)"\'S TURN**********":', note: 'OCR NS(2) for N$(2)' },
    { from: '3170 C,D:=0: FOR I=1 TO 39', to: '3170 C,D=0: FOR I=1 TO 39', note: 'OCR := for =' },
    { from: ':PRINT G$(31)" "G$(32)" "G$(34);:INPUT U: OSUB 3262', to: ':PRINT G$(31)" "G$(32)" "G$(34);:INPUT U: GOSUB 3262', note: 'OCR OSUB for GOSUB' },
  ],
  'poetry.bas': [
    { from: '1420 GO TO 1456', to: '1420 GO TO 1450', note: 'OCR 1456 for 1450' },
  ],
  'qubic.bas': [
    { from: '1622 GOTO 1628', to: '1622 GOTO 1626', note: 'OCR 1628 for 1626' },
  ],
  'reverse.bas': [
    { from: '350 IF R=0 THEN 520', to: '350 IF R=0 THEN 530', note: 'OCR 520 for 530 (try again prompt)' },
    { from: '410 FOR I=1 TO INT(R/2)', to: '410 FOR K=1 TO INT(R/2)', note: 'OCR I for K' },
    { from: '440 A(R-K+1)=Z', to: '440 A(R-K+1)=S', note: 'OCR Z for S' },
  ],
  'roulet.bas': [
    { from: '2980 PRINT T;" RED, EVEN, COLUMN 1"', to: '3290 PRINT T;" RED, EVEN, COLUMN 1"', note: 'OCR 2980 for 3290 (between 2970 and 3300)' },
  ],
  'salvo.bas': [
    { from: '1280DEFFNB(K)=K-INT(K/4)-SGN(K-1)', to: '1280DEFFNB(K)=K+INT(K/4)-SGN(K-1)', note: 'OCR - for + in INT(K/4)' },
    { from: '1300IFV+V2+FNB(K)>10THEN1260', to: '1300IFY+V*FNB(K)>10THEN1260', note: 'OCR V+V2+ for Y+V*' },
    { from: '1310IFV+FNB(K)<1THEN1260', to: '1310IFY+V*FNB(K)<1THEN1260', note: 'OCR V+ for Y+V*' },
    { from: '1320IFV2+FNA(K)>10THEN1260', to: '1320IFX+V2*FNB(K)>10THEN1260', note: 'OCR V2+FNA for X+V2*FNB' },
    { from: '1330IFV2+FNA(K)<1THEN1260', to: '1330IFX+V2*FNB(K)<1THEN1260', note: 'OCR V2+FNA for X+V2*FNB' },
    { from: '1360FORZ=1TOFNB(K)', to: '1360FORZ=0TOFNB(K)', note: 'OCR 1 for 0 in ship segment loop' },
    { from: '1370LETA(Z+FNA(K),X)=V+Z', to: '1370LETF(Z+FNA(K))=X+V2*Z', note: 'Restore F() coordinate assignment' },
    { from: '1380LETG(Z+FNA(K))=V+V2', to: '1380LETG(Z+FNA(K))=Y+V*Z', note: 'Restore G() coordinate assignment' },
    { from: '1410FORZ2=1TOU8+FNB(K)', to: '1410FORZ2=U8TOU8+FNB(K)', note: 'OCR 1 for U8' },
    { from: '1430IFSQR((F(Z3)-F(Z2))^2+(G(Z3)-G(Z2))^2)>3.59THEN1260', to: '1430IFSQR((F(Z3)-F(Z2))^2+(G(Z3)-G(Z2))^2)<3.59THEN1260', note: 'OCR > for < in spacing check' },
    { from: '1460FORZ=2TOFNB(K)', to: '1460FORZ=0TOFNB(K)', note: 'OCR 2 for 0 in ship placement loop' },
    { from: '1540LETB(Y,Z)=5', to: '1540LETB(Y,Z)=3', note: 'Battleship board code is 3 (matches line 3430)' },
    { from: '1570FORX=1TO4', to: '1570FORX=1TO3', note: 'Cruiser length is 3 squares' },
    { from: '1730IFJ$<>"HERE ARE YOUR SHIPS" THEN1890', to: '1730IFJ$<>"WHERE ARE YOUR SHIPS?" THEN1890', note: 'Restore secret ship reveal trigger string' },
    { from: '2030IFB(X,Y)=0THEN2070', to: '2030IFB(X,Y)=WTHEN2070', note: 'OCR 0 for W when counting player ship shots' },
    { from: '2230IFP3>0THEN2250', to: '2230IFP3>=ATHEN2260', note: 'Compare blank squares P3 against shots A' },
    { from: '2360IFY>10THEN2370', to: '2360IFY<=10THEN2390', note: 'Skip ILLEGAL error when Y<=10' },
    { from: '2390IFA(X,Y)=0THEN2440', to: '2390IFA(X,Y)>10THEN2440', note: 'Already shot check (>10)' },
    { from: '2440PRINT"YOU SHOT THERE BEFORE ON TURN"A"(X,Y)-10', to: '2440PRINT"YOU SHOT THERE BEFORE ON TURN"A(X,Y)-10', note: 'Remove stray quote in A(X,Y)-10' },
    { from: '2780FORX=1TO12', to: '2780FORX=1TO10', note: 'Grid X dimension is 10' },
    { from: '2850IFP3>0THEN2880', to: '2850IFP3>=ATHEN2880', note: 'Compare blank squares P3 against shots A' },
    { from: '2880IFA<>0THEN2900', to: '2880IFA<>0THEN2960', note: 'Branch to computer targeting on non-zero shots' },
    { from: '2910LETV=INT((RND(-1)+1)*10)+1)', to: '2910LETX=INT(RND(-1)*10+1)', note: 'Restore X random coordinate 1..10' },
    { from: '2920LETV2=INT((RND(-1)+1)*10)+1)', to: '2920LETY=INT(RND(-1)*10+1)', note: 'Restore Y random coordinate 1..10' },
    { from: '2930LETV3=INT(3*RND(-1)+1)', to: '2930LETV=INT(3*RND(-1))-1', note: 'Restore V direction offset -1..1' },
    { from: '2940LETV2=INT(3*RND(-1)+1)', to: '2940LETV2=INT(3*RND(-1))-1', note: 'Restore V2 direction offset -1..1' },
    { from: '3010LETH3=0', to: '3010LETR3=0', note: 'OCR H3 for R3' },
    { from: '3040LETH2=0', to: '3040LETR2=0', note: 'OCR H2 for R2' },
    { from: '3050LETH3=H3+1', to: '3050LETR3=R3+1', note: 'OCR H3 for R3' },
    { from: '3070IFX>0THEN3110', to: '3070IFX>10THEN3110', note: 'Check X upper bound >10' },
    { from: '3080IFX<0THEN3120', to: '3080IFX>0THEN3120', note: 'Check X lower bound >0' },
    { from: '3130IFY<0THEN3270', to: '3130IFY>0THEN3270', note: 'Check Y lower bound >0' },
    { from: '3210IFR2=6THEN3830', to: '3210IFR2=6THEN3020', note: 'Retry random shot search when R2=6' },
    { from: '3230LETH2=R2+1', to: '3230LETR2=R2+1', note: 'OCR H2 for R2' },
    { from: '3470LETA(F(W),G(W))=10+C', to: '3470LETB(F(W),G(W))=10+C', note: 'Computer shots mark player board B()' },
    { from: '3630IFH(M2)>0THEN3650', to: '3630IFH(M2)<>H(Q)THEN3650', note: 'Compare hit ship types' },
    { from: '3660IFM3<>(INT(Q)+.5)+1+INT(INT(Q)+.5)/3)THEN3470', to: '3660IFM3<>INT(H(Q)+.5)+1+INT(INT(H(Q)+.5)/3)THEN3470', note: 'Restore H(Q) ship length formula' },
    { from: '3680IFH(M2)<>0THEN3710', to: '3680IFH(M2)<>H(Q)THEN3710', note: 'Clear matching sunk ship hit records' },
    { from: '3750FORW=1TO12', to: '3750FORQ=1TO12', note: 'Match 3790 NEXT Q' },
    { from: '3830LETR(R,S)=0', to: '3830LETK(H,S)=0', note: 'Clear scoring matrix K(H,S)' },
    { from: '3910LETA(H,S)=-100000', to: '3910LETK(H,S)=-100000', note: 'Mark already shot cell in K(H,S)' },
    { from: '3960IFH+M+1.5+N+1<>E(U)THEN3980', to: '3960IFB(H+M,S+N)<>E(U)THEN3980', note: 'OCR mangled B(H+M,S+N) neighbor test' },
    { from: '3970LETA(H,S)=K(H,S)+E(U)-2*INT(H(U))+.5)', to: '3970LETK(H,S)=K(H,S)+E(U)-2*INT(H(U)+.5)', note: 'Update K(H,S) score and balance parens' },
    { from: '4120LETQ9=M', to: '4120LETW9=M', note: 'Track index in W9 matching line 4110' },
    { from: '4131IFR>0THEN4140', to: '4131IFH>0THEN4140', note: 'OCR R for H' },
    { from: '4132IFR=0THEN4210', to: '4132IFH=0THEN4210', note: 'OCR R for H' },
    { from: '4160IFF(M)<>0THEN4190', to: '4160IFF(M)<>HTHEN4180', note: 'Skip duplicate candidate coordinates' },
    { from: '4170IFG(M)<>0THEN4210', to: '4170IFG(M)=STHEN4210', note: 'Skip duplicate candidate coordinates' },
  ],
  'target.bas': [
    { from: '100 R=1\\R1=57,296\\RANDOMIZE', to: '100 R=1\\R1=57.296\\RANDOMIZE', note: 'OCR comma for decimal point in 180/PI' },
    { from: '790 PRINT "SHOT ABOVE TARGET"Z2"KILOMETERS,"\\GOTO 8220', to: '790 PRINT "SHOT ABOVE TARGET"Z2"KILOMETERS,"\\GOTO 820', note: 'OCR 8220 for 820' },
  ],
  'tictac.bas': [
    { from: '2150 DATA 2,2,0,0,0,1,1,3,3,1,3,3,1,1,2,3,2,2,3,2,1', to: '2150 DATA 2,2,0,0,0,1,1,3,3,1,3,3,1,1,2,3,2,2,3,2,1,2', note: 'Missing 22nd DATA item (1,2) clipped at page margin' },
  ],
  'ugly.bas': [
    { from: '327 IF F=? THEN 323', to: '327 IF F=7 THEN 329', note: 'OCR ?/323 for 7/329 (nose print)' },
  ],
  'yahtze.bas': [
    { from: '1760 GOSUB 5600', to: '1760 GOSUB 5590', note: 'Target 5590 prompt' },
    { from: '2200 GOSUB 5600', to: '2200 GOSUB 5590', note: 'Target 5590 prompt' },
    { from: '6178 ON H(I,S)-7 GOTO 6330,6350,6370,6390,6410,6430', to: '6180 ON H(I,S)-7 GOTO 6330,6350,6370,6390,6410,6430', note: 'OCR 6178 for 6180' },
    { from: '6580 PRINT "THE WINNER IS ";NS(1);" WITH ";K(1);" POINTS."', to: '6580 PRINT "THE WINNER IS ";N$(1);" WITH ";K(1);" POINTS."', note: 'OCR NS for N$' },
    { from: '6610 PRINT NS(Y);" FINISHES WITH ";K(Y);" POINTS."', to: '6610 PRINT N$(Y);" FINISHES WITH ";K(Y);" POINTS."', note: 'OCR NS for N$' },
  ],
};

export function applyOcrErrata(filename, rawText) {
  const patches = OCR_ERRATA[filename];
  if (!patches || patches.length === 0) return { text: rawText, patchCount: 0 };
  let text = rawText;
  let count = 0;
  for (const p of patches) {
    if (text.includes(p.from)) {
      text = text.replace(p.from, p.to);
      count++;
    }
  }
  return { text, patchCount: count };
}
