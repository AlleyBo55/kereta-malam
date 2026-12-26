"""Writes cast.json: who sits/stands where in the carriage. World: x across (+-1.4), y along the car, z up."""
import json, math
SEATX=1.13; B=[-4.82,0,4.82]
seat=lambda c,i: round(B[c]+(i-3)*.46,3)
end=lambda s,j: round(s*8.72+(j-1)*.46,3)
DN={"kind":"jeans","c":[.035,.055,.10],"b":"micro_weave_denim_N"}; DB={"kind":"jeans","c":[.012,.014,.02],"b":"micro_weave_denim_N"}; DL={"kind":"jeans","c":[.12,.19,.29],"b":"micro_weave_denim_N"}
KH={"kind":"trousers","c":[.22,.16,.09],"b":"micro_weave_plain_normal"}; BK={"kind":"trousers","c":[.014,.014,.016],"b":"micro_weave_plain_normal"}; GR={"kind":"trousers","c":[.07,.07,.075],"b":"micro_weave_plain_normal"}
SK=lambda *c:{"kind":"skirt","c":list(c)}
T=lambda k,*c,**o:{"kind":k,"c":list(c),**o}
SN=lambda *c:{"kind":"sneaker","c":list(c)}; SD=lambda *c:{"kind":"sandal","c":list(c),"sole":[x*.8 for x in c]}
P=[]
def sit(id,who,sex,h,side,y,pose,top,bot,shoes,**k): P.append(dict(id=id,who=who,sex=sex,height=h,pose=pose,outfit={"top":top,"bottom":bot},shoes=shoes,pos=[side*SEATX,y],rot=-90*side,**k))
def stand(id,who,sex,h,x,y,rot,pose,top,bot,shoes,**k): P.append(dict(id=id,who=who,sex=sex,height=h,pose=pose,outfit={"top":top,"bottom":bot},shoes=shoes,pos=[x,y],rot=rot,**k))
W=lambda *c:{"c":list(c)}
PECI={"kind":"peci","c":[.008,.008,.009]}; CAP=lambda *c:{"kind":"ball","c":list(c)}; CH=[.020,.012,.008]; BR=[.045,.022,.010]; GY=[.16,.15,.14]
SMA={"kind":"trousers","c":[.16,.17,.19],"b":"micro_weave_plain_normal"}; NV={"kind":"trousers","c":[.016,.022,.045],"b":"micro_weave_plain_normal"}; OL={"kind":"trousers","c":[.06,.065,.035],"b":"micro_weave_plain_normal"}; CR={"kind":"trousers","c":[.45,.38,.28],"b":"micro_weave_plain_normal"}
BLUEM=[.40,.55,.62]; WM=[.66,.66,.66]; BM=[.02,.02,.022]
# Faces follow Indonesia's real mix: Javanese/Sundanese/Betawi, Malay, Chinese-, Arab-, Indian-Indonesian, Eastern Indonesian, Indo-European and a few foreigners.
# bench 0, left
sit("a01","Kelvin","m",1.71,-1,seat(0,0),"sit_phone_one",T("shirt",.50,.60,.72),BK,SN(.02,.016,.014),hair="Hair_S_SideSweptFringe",lanyard=[.02,.10,.42],spread=.24)          # Chinese-Indonesian office worker
sit("a02","Lani","f",1.51,-1,seat(0,1),"sit_lap",T("long",.09,.16,.10,p="parang",c2=[.55,.40,.20],s=9,len=.32,loose=.022),SK(.03,.05,.035),SD(.10,.05,.03),hijab=W(.05,.20,.13),head=[14,8,0])   # Javanese ibu, batik tunic
sit("a03","Sunita","f",1.58,-1,seat(0,2),"sit_phone_two",T("long",.62,.33,.36,len=.30,loose=.022),SK(.30,.14,.17),SN(.6,.56,.54),hijab=W(.70,.45,.45),tone=0)                                    # Arab-Indonesian, dusty pink gamis
sit("a04","Aoi","m",1.65,-1,seat(0,4),"sit_cross",T("half",.30,.12,.035,p="kawung",c2=[.035,.018,.010],s=9),BK,SD(.03,.02,.015),hair="Hair_S_RecedeMessy",hairc=GY,cap=PECI,tone=1,mustache="Mustache_S_Full",head=[22,-6,5])  # bapak in peci and batik
sit("a05","Vivian","f",1.61,-1,seat(0,5),"sit_phone_two",T("half",.60,.58,.55,p="stripe",c2=[.12,.22,.42],s=16),DL,SN(.6,.6,.58),hair="Hair_M_BobStraight",mask=BLUEM,hairc=CH)                  # Chinese-Indonesian student
sit("a06","Grace","f",1.52,-1,seat(0,6),"sit_lap_bag",T("long",.40,.30,.50,p="mega",c2=[.62,.52,.68],s=6,len=.28),SK(.12,.07,.16),SD(.05,.03,.02),hijab=W(.45,.32,.55),bag={"c":[.10,.055,.03],"size":[.30,.12,.24]},head=[6,-14,0])
# bench 0, right
sit("b01","Sunita","f",1.58,1,seat(0,0),"sit_phone_one",T("half",.55,.24,.03,len=.26,loose=.02),DB,SD(.10,.05,.02),hair="Hair_L_Straight",spread=.1,tone=1)                                          # Indian-Indonesian, mustard kurta
sit("b02","Bo","m",1.67,1,seat(0,1),"sit_lap_bag",T("polo",.10,.12,.30),KH,SN(.03,.03,.035),hair="Hair_S_BrushCut",bag={"c":[.16,.018,.03]},head=[26,5,0])                                 # Chinese-Indonesian, polo
sit("b03","Isaiah","m",1.72,1,seat(0,2),"sit_phone_two",T("tee",.55,.44,.05),DN,SD(.03,.025,.02),hair="Hair_S_BrushCut",spread=.28)                                                         # Eastern Indonesian (Ambon/Papua)
sit("b04","Jorge","m",1.68,1,seat(0,3),"sit_lap",T("jacket",.02,.23,.07,loose=.02),BK,SD(.04,.03,.02),hair="Hair_S_RecedeMessy",cap=CAP(.02,.03,.025),mustache="Mustache_S_Full",head=[14,12,3],spread=.32)  # ojek driver, green jacket
sit("b05","Aera","f",1.55,1,seat(0,5),"sit_phone_two",T("shirt",.66,.66,.64),{"kind":"skirt","c":[.16,.17,.19]},SN(.02,.02,.02),hijab=W(.66,.66,.65),tone=0)                               # SMA student uniform
sit("b06","Tuya","f",1.57,1,seat(0,6),"sit_lap_bag",T("jacket",.62,.42,.40),DL,SN(.6,.55,.52),hair="Hair_L_Straight",hairc=CH,bag={"c":[.50,.44,.34],"size":[.32,.10,.28]},head=[20,-10,-6]) # Korean/Chinese look
# bench 1
sit("c01","Lorenzo","m",1.74,-1,seat(1,0),"sit_phone_one",T("half",.08,.16,.26,p="mega",c2=[.45,.52,.55],s=6),KH,SN(.05,.03,.02),hair="Hair_S_Casual",hairc=CH,goatee=1,mustache="Mustache_S_Full",lanyard=[.45,.03,.03])  # Latin / Arab look, batik Friday
sit("c02","Celeste","f",1.56,-1,seat(1,1),"sit_phone_two",T("long",.03,.12,.20,len=.30,loose=.022),SK(.02,.07,.12),SN(.5,.48,.45),hijab=W(.04,.18,.28),mask=WM)
sit("c03","Trey","m",1.70,-1,seat(1,3),"sit_cross",T("half",.36,.05,.04,p="plaid",c2=[.03,.03,.04],s=9),DN,SD(.03,.03,.035),hair="Hair_S_Messy",head=[32,0,9])                      # Melayu, flannel, asleep
sit("c04","Sookja","f",1.54,-1,seat(1,5),"sit_lap",T("half",.50,.10,.12,p="kawung",c2=[.62,.45,.22],s=10),BK,SD(.05,.03,.03),hair="Hair_S_Updo",hairc=GY,head=[10,18,0],tone=0)            # Chinese-Indonesian oma, red batik
sit("d01","Walter","m",1.67,1,seat(1,0),"sit_lap",T("shirt",.62,.62,.58),BK,SD(.03,.02,.015),hair="Hair_S_BrushCut",cap=PECI,mustache="Mustache_S_Full",goatee=1,head=[4,-20,0])           # koko shirt and peci
sit("d02","Ada","f",1.57,1,seat(1,2),"sit_phone_one",T("long",.03,.03,.034,len=.30,loose=.024),SK(.028,.028,.032),SN(.4,.4,.4),hijab=W(.022,.022,.025),mask=BLUEM)
sit("d03","Victor","m",1.75,1,seat(1,3),"sit_phone_two",T("tee",.05,.055,.06),DL,SN(.6,.6,.58),hair="Hair_S_Clean",hairc=BR,goatee=1)                                                      # Indo-Arab
sit("d04","Etta","f",1.56,1,seat(1,5),"sit_lap_bag",T("long",.66,.55,.36,len=.26),SK(.30,.20,.10),SD(.08,.04,.02),hijab=W(.55,.34,.12),bag={"c":[.33,.05,.05],"size":[.30,.14,.26]},head=[18,6,0])
# bench 2 and the far end
sit("e01","Kelvin","m",1.68,-1,seat(2,1),"sit_phone_two",T("hoodie",.26,.27,.29),BK,SN(.5,.5,.5),hair="Hair_S_Casual",mask=BM,tone=1)
sit("e02","Vivian","f",1.55,-1,seat(2,3),"sit_phone_one",T("long",.18,.30,.24,len=.28),SK(.10,.16,.13),SN(.5,.5,.5),hijab=W(.36,.50,.42),tone=1)
sit("e03","Bruce","m",1.80,1,seat(2,1),"sit_phone_one",T("half",.30,.42,.50,p="plaid",c2=[.60,.62,.60],s=8),CR,SN(.25,.18,.12),hair="Hair_S_SideSweptFringe",hairc=[.10,.055,.025])         # European look
sit("e04","Jelena","f",1.68,1,seat(2,3),"sit_phone_two",T("tee",.55,.52,.45),DL,SN(.6,.6,.6),hair="Hair_M_Layered",hairc=[.14,.075,.032])                                                   # Indo-European
sit("e05","Orlando","m",1.70,1,seat(2,5),"sit_phone_one",T("jacket",.03,.06,.14),DN,SN(.4,.04,.04),hair="Hair_S_Casual",cap=CAP(.30,.03,.03))
sit("e06","Sookja","f",1.51,-1,end(-1,1),"sit_lap",T("long",.09,.12,.20,p="parang",c2=[.42,.40,.34],s=9,len=.28),SK(.04,.04,.07),SD(.04,.03,.03),hijab=W(.14,.20,.36),head=[16,-10,0],tone=1)
# standing: straps hang from bars at x=+-0.70, ring centre z=1.64; rot 90 faces +x, -90 faces -x
stand("s01","Mateo","m",1.73,.38,-2.55,90,"stand_strap_phone2",T("shirt",.56,.60,.66),NV,SN(.02,.016,.014),hair="Hair_S_Clean",hairc=CH,grip=[-.16,-.32,1.64],hand="r",lanyard=[.03,.28,.14],bag={"c":[.018,.02,.026],"back":1})
stand("s02","Tuya","f",1.59,-.36,-2.10,-90,"stand_strap_phone2",T("long",.24,.36,.42,len=.24),DN,SN(.5,.5,.48),hijab=W(.62,.56,.46),grip=[.16,-.34,1.64],hand="l",tone=1)
stand("s03","Mikel","m",1.72,-.36,2.35,-90,"stand_strap",T("hoodie",.16,.03,.035),DB,SN(.5,.5,.5),hair="Hair_S_Messy",mask=BM,grip=[-.16,-.34,1.64],hand="r",bag={"c":[.05,.065,.05],"back":1},head=[10,10,0],tone=1)
stand("s04","Celeste","f",1.62,.38,2.75,90,"stand_strap_phone2",T("shirt",.60,.46,.42),BK,SN(.03,.03,.03),hair="Hair_S_LowPonytail",hairc=BR,grip=[.16,-.32,1.64],hand="l",lanyard=[.40,.18,.02])
stand("s05","Mikel","m",1.71,.10,6.95,170,"stand_phone_two",T("shirt",.66,.66,.64),SMA,SN(.02,.02,.02),hair="Hair_S_BrushCut",bag={"c":[.03,.05,.12],"back":1})                            # SMA student
stand("s06","Aera","f",1.55,-.40,-.55,-90,"stand_strap",T("long",.60,.30,.16,len=.28),SK(.12,.07,.05),SN(.5,.48,.5),hijab=W(.62,.30,.14),grip=[.15,-.30,1.64],hand="l",head=[12,-12,0],tone=1)
stand("g01","Dominic","m",1.70,-.98,-7.05,62,"stand_guard",T("shirt",.60,.53,.40),BK,SN(.012,.012,.012),hair="Hair_S_BrushCut",cap=CAP(.012,.012,.014),vest=1,mustache="Mustache_S_Full",head=[2,-16,0])   # satpam by the door
# --- more passengers: fill the empty seats, and a loose standing crowd further down
sit("a07","Omari","m",1.73,-1,seat(0,3),"sit_phone_two",T("jacket",.05,.055,.07),DN,SN(.5,.5,.48),hair="Hair_S_BrushCut",mask=BM)
sit("b07","Etta","f",1.55,1,seat(0,4),"sit_phone_one",T("long",.28,.33,.20,len=.28,loose=.02),SK(.14,.16,.10),SN(.5,.48,.44),hijab=W(.40,.44,.28))
sit("c05","Walter","m",1.66,-1,seat(1,2),"sit_lap",T("half",.60,.58,.52,p="stripe",c2=[.30,.34,.40],s=12),KH,SD(.05,.03,.02),hair="Hair_S_RecedeMessy",hairc=GY,head=[16,14,0])
sit("c06","Zuri","f",1.62,-1,seat(1,4),"sit_phone_two",T("tee",.55,.20,.24),DB,SN(.6,.6,.6),hair="Hair_S_Updo")
sit("c07","Bo","m",1.70,-1,seat(1,6),"sit_cross",T("hoodie",.05,.10,.20),KH,SN(.4,.4,.4),hair="Hair_S_Casual",head=[28,0,-8])
sit("d05","Lani","f",1.50,1,seat(1,1),"sit_phone_one",T("long",.45,.16,.20,p="kawung",c2=[.66,.50,.34],s=9,len=.28),SK(.16,.05,.07),SD(.06,.03,.02),hijab=W(.50,.16,.20))
sit("d06","Orlando","m",1.69,1,seat(1,4),"sit_lap_bag",T("shirt",.42,.50,.46),BK,SN(.02,.018,.016),hair="Hair_S_Clean",lanyard=[.03,.03,.035],bag={"c":[.02,.022,.028]},head=[24,6,0])
sit("d07","Celeste","f",1.60,1,seat(1,6),"sit_phone_two",T("half",.62,.60,.60),DN,SN(.55,.55,.55),hair="Hair_L_Straight",hairc=BR)
sit("e07","Jorge","m",1.67,-1,seat(2,5),"sit_lap",T("tee",.12,.16,.13),BK,SD(.03,.03,.03),hair="Hair_S_BrushCut",mustache="Mustache_S_Full",head=[26,-8,4])
sit("e08","Ada","f",1.57,-1,seat(2,6),"sit_phone_two",T("long",.55,.50,.62,len=.26),SK(.24,.20,.32),SN(.5,.5,.5),hijab=W(.60,.55,.68))
stand("s07","Victor","m",1.74,.38,-.75,90,"stand_strap_phone2",T("polo",.03,.10,.16),KH,SN(.03,.02,.015),hair="Hair_S_Casual",grip=[-.16,-.32,1.64],hand="r",bag={"c":[.03,.032,.036],"back":1})
stand("s08","Asha","f",1.60,-.37,1.35,-90,"stand_strap_phone2",T("long",.10,.24,.30,len=.24),DB,SN(.5,.5,.5),hijab=W(.12,.30,.36),grip=[.16,-.33,1.64],hand="l",mask=WM)
stand("s09","Kelvin","m",1.70,.37,.85,90,"stand_strap",T("half",.10,.12,.09,p="plaid",c2=[.35,.30,.14],s=9),DN,SN(.5,.5,.5),hair="Hair_S_Messy",tone=1,grip=[.15,-.33,1.64],hand="l",head=[10,-8,0],bag={"c":[.05,.05,.055],"back":1})
stand("s10","Tuya","f",1.58,-.37,3.55,-90,"stand_strap_phone2",T("shirt",.60,.56,.58),NV,SN(.02,.02,.02),hair="Hair_M_BobStraight",grip=[.16,-.33,1.64],hand="l",mask=BLUEM,lanyard=[.30,.05,.25])
# standing near the viewer: at the straps of the first bench and in the door bays
stand("s11","Lorenzo","m",1.75,.40,-4.35,90,"stand_strap_phone2",T("shirt",.44,.52,.62),BK,SN(.03,.02,.015),hair="Hair_S_Clean",hairc=CH,goatee=1,grip=[-.16,-.30,1.64],hand="r",bag={"c":[.02,.022,.03],"back":1})
stand("s12","Sunita","f",1.59,-.40,-3.75,-90,"stand_strap",T("long",.50,.42,.34,len=.28),SK(.22,.17,.13),SN(.55,.52,.5),hijab=W(.58,.48,.38),grip=[-.15,-.30,1.64],hand="r",head=[10,12,0])
stand("s13","Trey","m",1.70,.98,-6.95,-96,"stand_phone_two",T("hoodie",.30,.31,.33),DN,SN(.6,.6,.6),hair="Hair_S_BrushCut")
stand("s14","Vivian","f",1.62,.95,-2.72,-70,"stand_phone_two",T("jacket",.06,.09,.16),DL,SN(.6,.6,.6),hair="Hair_S_LowPonytail",mask=WM)
stand("s15","Aoi","m",1.66,-.98,-2.15,75,"stand_phone_two",T("half",.10,.20,.14,p="mega",c2=[.50,.48,.36],s=6),BK,SN(.02,.018,.016),hair="Hair_S_Clean",hairc=GY)
stand("s16","Isaiah","m",1.74,-.95,2.75,100,"stand_phone_two",T("tee",.40,.05,.05),DB,SN(.5,.5,.5),hair="Hair_S_BrushCut",bag={"c":[.03,.03,.035],"back":1})
stand("s17","Grace","f",1.53,.40,-5.55,90,"stand_strap",T("long",.30,.12,.16,len=.28),SK(.10,.04,.06),SD(.05,.03,.02),hijab=W(.34,.10,.15),grip=[.15,-.28,1.62],hand="l",head=[10,-14,0],tone=1)
json.dump(P,open("cast.json","w"),indent=0); print(len(P)," ".join(p["id"] for p in P))
