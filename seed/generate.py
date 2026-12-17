"""デモ用シードSQLを生成するスクリプト。

日付はSQLiteの式（date('now', ...)）で埋め込むため、いつ投入しても
「今日のイベント」「直近の実施記録」として表示される。
実行: python3 seed/generate.py > seed/seed.sql
"""
import json

PW = "pbkdf2$100000$E+GCd3XQKXGthczoei3n4Q==$2s0mBB4XSVn2ATrNQEFL0GpJEPgX9HQlSyhoeIBDT60="
NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')"


def q(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (list, dict)):
        v = json.dumps(v, ensure_ascii=False)
    return "'" + str(v).replace("'", "''") + "'"


def ago(days, hhmm="00:00"):
    """JSTの n日前 hh:mm を UTC ISO 文字列にする SQL 式"""
    h, m = map(int, hhmm.split(":"))
    return (f"strftime('%Y-%m-%dT%H:%M:00.000Z', date('now','+9 hours','{-days:+d} days'),"
            f" '+{h} hours', '+{m} minutes', '-9 hours')")


def jst_date(days):
    return f"date('now','+9 hours','{-days:+d} days')"


out = ["-- 自動生成: python3 seed/generate.py > seed/seed.sql", "PRAGMA foreign_keys = ON;"]

# ---------- リスクタグ定義 ----------
tags = [
    ("knee", "膝痛注意", "🦵", "amber", ["深いスクワット", "正座・しゃがみ込み", "ジャンプ・踏み込み動作"], ["椅子に座っての膝伸ばし", "浅いスクワット（膝はつま先より前に出さない）", "タオルつぶし"]),
    ("lumbar_kyphosis", "腰痛・円背傾向", "🧍", "orange", ["体幹の強い前屈", "勢いをつけた体のひねり", "うつ伏せでの反らし運動"], ["座って骨盤の前後傾", "胸を開くストレッチ（壁を使う）", "あご引き運動"]),
    ("bp_dizziness", "高血圧・めまい注意", "❤️", "rose", ["息を止めて力む動作", "頭を心臓より下げる姿勢", "急な立ち上がり・方向転換"], ["声を出して数えながら呼吸を続ける", "座位中心のメニュー", "立ち上がりは3秒かけてゆっくり"]),
    ("balance", "バランス低下", "⚖️", "violet", ["支えなしの片脚立ち", "目を閉じての立位動作", "素早いステップ"], ["椅子の背や壁に手を添える", "座位でのバリエーション", "足幅を広げて行う"]),
    ("shoulder", "肩痛注意", "💪", "sky", ["痛みの出る高さまでの腕上げ", "反動をつけた腕回し"], ["痛みのない範囲での腕上げ", "テーブル上で腕を滑らせる運動"]),
    ("osteoporosis", "骨粗鬆症注意", "🦴", "teal", ["強い前屈・ひねり", "衝撃の加わる動き（ジャンプ）"], ["背筋を伸ばす運動", "支えありのかかと上げ"]),
]
for i, (code, label, icon, color, avoid, alt) in enumerate(tags):
    out.append(f"INSERT INTO risk_tag_definitions VALUES ({q(code)},{q(label)},{q(icon)},{q(color)},{q(avoid)},{q(alt)},{i});")

# ---------- ユーザー ----------
out.append(f"INSERT INTO users (id,role,login_id,password_hash,name,name_kana,nickname,font_scale,created_at,updated_at) VALUES "
           f"('t1','therapist','kazu&yu_wellkazu',{q(PW)},'小塚 和弘','コツカ カズヒロ','こつか先生','normal',{NOW},{NOW});")

members = [
    # id, code, name, kana, nickname, birth, gender, invite
    ("m1", "WL-0001", "山田 花子", "ヤマダ ハナコ", "はなこ", "1954-04-12", "女性", "inv-demo-0001"),
    ("m2", "WL-0002", "佐藤 一郎", "サトウ イチロウ", "いっちゃん", "1948-09-03", "男性", "inv-demo-0002"),
    ("m3", "WL-0003", "鈴木 和子", "スズキ カズコ", "かずこ", "1957-01-25", "女性", "inv-demo-0003"),
    ("m4", "WL-0004", "高橋 正男", "タカハシ マサオ", "まさお", "1945-06-18", "男性", "inv-demo-0004"),
    ("m5", "WL-0005", "田中 美代子", "タナカ ミヨコ", "みよちゃん", "1960-11-30", "女性", "inv-demo-0005"),
]
for mid, code, name, kana, nick, birth, gender, inv in members:
    out.append(
        f"INSERT INTO users (id,role,member_code,invite_code,invite_expires_at,name,name_kana,nickname,birth_date,font_scale,created_at,updated_at) VALUES "
        f"({q(mid)},'member',{q(code)},{q(inv)},'2099-12-31T00:00:00.000Z',{q(name)},{q(kana)},{q(nick)},{q(birth)},'large',{ago(60)},{NOW});")
    out.append(f"INSERT INTO member_profiles (user_id,therapist_id,gender,phone,notes) VALUES ({q(mid)},'t1',{q(gender)},'090-0000-000{mid[-1]}',NULL);")

# ---------- 問診 ----------
intakes = [
    ("m1", ["変形性膝関節症"], [{"area": "右膝", "nrs": 5}], "階段の下りで右膝が痛む。正座ができない。", 128, 78, 0),
    ("m2", ["腰部脊柱管狭窄症", "骨粗鬆症"], [{"area": "腰", "nrs": 4}], "長く歩くと腰から足がしびれる。背中が丸くなってきたと言われる。", 135, 82, 1),
    ("m3", ["高血圧（服薬中）"], [], "朝起きるとき、立ちくらみがすることがある。", 162, 96, 0),
    ("m4", ["脳梗塞（5年前・軽度）"], [{"area": "左膝", "nrs": 2}], "ふらつきがあり、昨年2回転倒した。", 140, 85, 2),
    ("m5", [], [], "特に痛みはない。体力づくりのため参加。", 118, 72, 0),
]
for i, (mid, hist, pain, sym, sys, dia, fall) in enumerate(intakes):
    out.append(f"INSERT INTO intake_forms VALUES ('in{i+1}',{q(mid)},{q(hist)},{q(pain)},{q(sym)},{sys},{dia},{fall},{ago(30)});")

# ---------- リスクタグ付与 ----------
mtags = [
    ("m1", "knee", "ai", "問診で右膝痛（NRS5）、階段下降時痛あり", 0.92, "approved"),
    ("m2", "lumbar_kyphosis", "ai", "脊柱管狭窄症の既往、側面姿勢で胸椎後弯の増強", 0.88, "approved"),
    ("m2", "osteoporosis", "manual", "骨粗鬆症の既往", None, "approved"),
    ("m3", "bp_dizziness", "ai", "収縮期血圧162mmHg、起立時のめまい", 0.9, "approved"),
    ("m4", "balance", "ai", "過去1年で2回転倒、脳梗塞既往", 0.95, "approved"),
    ("m4", "knee", "ai", "左膝痛（NRS2）の訴え", 0.55, "suggested"),
]
for i, (mid, code, src, reason, conf, st) in enumerate(mtags):
    out.append(f"INSERT INTO member_risk_tags (id,member_id,tag_code,source,reason,confidence,status,created_at,reviewed_at) VALUES "
               f"('rt{i+1}',{q(mid)},{q(code)},{q(src)},{q(reason)},{q(conf)},{q(st)},{ago(20)},{ago(19) if st != 'suggested' else 'NULL'});")

# ---------- エクササイズ ----------
def yt(name):
    from urllib.parse import quote
    return "https://www.youtube.com/results?search_query=" + quote(name + " 高齢者 体操")

exercises = [
    ("ex1", "椅子に座って膝伸ばし", "太ももの前の筋肉（大腿四頭筋）を鍛えます。", ["椅子に深く座り、背すじを伸ばす", "片方の膝をゆっくり伸ばし、つま先を天井へ向ける", "5秒止めて、ゆっくり下ろす"], "膝に痛みが出る場合は伸ばす角度を小さくしましょう。", "sitting", [], None, 10, 2, 5),
    ("ex2", "浅いスクワット", "椅子の背につかまり、足腰を鍛えます。", ["椅子の背に両手を添えて立つ", "お尻を少し後ろに引きながら膝を軽く曲げる", "膝がつま先より前に出ないようにして戻る"], "深く曲げすぎないこと。", "standing", [], None, 10, 2, None),
    ("ex3", "スクワット（深め）", "太もも・お尻をしっかり鍛えます。", ["足を肩幅に開いて立つ", "太ももが床と平行になるまで腰を落とす", "ゆっくり立ち上がる"], "膝や腰に痛みがある方は行わないでください。", "standing", ["knee", "balance", "osteoporosis"], "ex2", 10, 2, None),
    ("ex4", "かかと上げ（椅子につかまって）", "ふくらはぎを鍛え、転倒を予防します。", ["椅子の背につかまって立つ", "ゆっくりかかとを上げる", "ゆっくり下ろす"], "ふらつく場合は両手でしっかりつかまりましょう。", "standing", [], None, 15, 2, None),
    ("ex5", "片脚立ち（支えなし）", "バランス能力を高めます。", ["まっすぐ立つ", "片脚を床から少し上げる", "30秒保つ"], "転倒の危険があるため必ず周囲を確認。", "standing", ["balance", "bp_dizziness"], "ex4", None, 2, 30),
    ("ex6", "胸を開くストレッチ", "丸くなった背中と肩を伸ばします。", ["椅子に座り、両手を後ろで組む", "胸を前に張り、肩甲骨を寄せる", "呼吸を続けながら10秒保つ"], "息を止めないようにしましょう。", "sitting", [], None, 5, 1, 10),
    ("ex7", "体幹ひねり運動", "腰まわりの柔軟性を高めます。", ["椅子に座り、胸の前で腕を組む", "上半身を左右にリズムよくひねる"], "腰痛・骨粗鬆症の方は控えてください。", "sitting", ["lumbar_kyphosis", "osteoporosis"], "ex8", 10, 2, None),
    ("ex8", "座って骨盤の前後傾", "腰に負担をかけずに骨盤まわりを動かします。", ["椅子に浅く座る", "おへそを前に出すように骨盤を起こす", "背中を丸めるように骨盤を倒す"], "痛みのない範囲でゆっくり行います。", "sitting", [], None, 10, 2, None),
    ("ex9", "立って前屈ストレッチ", "太ももの裏を伸ばします。", ["足を揃えて立つ", "膝を伸ばしたまま上体を前に倒す"], "血圧が高い方・腰痛のある方は行わないでください。", "standing", ["bp_dizziness", "lumbar_kyphosis", "osteoporosis"], "ex6", None, 1, 20),
    ("ex10", "あご引き運動", "頭が前に出る姿勢を整えます。", ["背すじを伸ばして座る", "あごを水平に後ろへ引く（二重あごを作るように）", "5秒保って戻す"], "首に痛みが出たら中止。", "sitting", [], None, 10, 1, 5),
]
for e in sorted(exercises, key=lambda x: 0 if x[7] is None else 1):
    eid, name, desc, steps, caut, posture, contra, alt, reps, sets, hold = e
    out.append(f"INSERT INTO exercises VALUES ({q(eid)},{q(name)},{q(desc)},{q(steps)},{q(caut)},NULL,{q(yt(name))},{q(posture)},{q(contra)},{q(alt)},{q(reps)},{q(sets)},{q(hold)});")

# ---------- 処方 ----------
ex_by_id = {e[0]: e for e in exercises}

def add_prescription(pid, member, title, source, items, days_ago, event=None, status="active"):
    out.append(f"INSERT INTO prescriptions VALUES ({q(pid)},{q(member)},'t1',{q(event)},{q(title)},NULL,{q(source)},{q(status)},{jst_date(days_ago)},NULL,{ago(days_ago, '12:00')});")
    for i, ex in enumerate(items):
        e = ex_by_id[ex]
        out.append(f"INSERT INTO prescription_items VALUES ({q(pid + '_' + str(i))},{q(pid)},{q(ex)},{q(e[8])},{q(e[9])},{q(e[10])},'毎日',NULL,{i});")

# ---------- イベント ----------
out.append(f"INSERT INTO events VALUES ('e0','t1','group','いきいき健康体操教室（第1回）','椅子を使った転倒予防体操','松山市 みどり公民館 2F ホール',{ago(7,'10:00')},{ago(7,'11:30')},20,'completed','past-token-e0-xxxxxxxx',NULL,{ago(14)},{ago(7)});")
out.append(f"INSERT INTO events VALUES ('e_p1','t1','personal','パーソナル評価（山田様）','膝の評価と自主トレ見直し','WellnessLink スタジオ',{ago(2,'14:00')},{ago(2,'15:00')},1,'completed','personal-token-p1-xxxxxx',NULL,{ago(5)},{ago(2)});")
add_prescription("p_tpl", None, "本日の復習メニュー（第2回）", "template", ["ex1", "ex3", "ex7", "ex4", "ex6"], 1)
out.append(f"INSERT INTO events VALUES ('e1','t1','group','いきいき健康体操教室（第2回）','椅子を使った転倒予防体操と姿勢チェック','松山市 みどり公民館 2F ホール',{ago(0,'10:00')},{ago(0,'11:30')},20,'scheduled','demo-checkin-token-0001','p_tpl',{ago(10)},{NOW});")
out.append(f"INSERT INTO events VALUES ('e2','t1','group','いきいき健康体操教室（第3回）','バランス強化と自主トレ振り返り','松山市 みどり公民館 2F ホール',{ago(-7,'10:00')},{ago(-7,'11:30')},20,'scheduled','demo-checkin-token-0002',NULL,{ago(10)},{NOW});")

for mid, *_ in members:
    out.append(f"INSERT INTO event_participants VALUES ('e0',{q(mid)},'attended',{ago(10)},{ago(7,'09:50')},'qr');")
for mid in ["m1", "m2", "m3", "m4", "m5"]:
    attended = mid in ("m1", "m2", "m3")
    out.append(f"INSERT INTO event_participants VALUES ('e1',{q(mid)},{q('attended' if attended else 'reserved')},{ago(6)},{ago(0,'09:45') if attended else 'NULL'},{q('qr' if attended else None)});")
for mid in ["m1", "m3", "m5"]:
    out.append(f"INSERT INTO event_participants VALUES ('e2',{q(mid)},'reserved',{ago(1)},NULL,NULL);")
out.append(f"INSERT INTO event_participants VALUES ('e_p1','m1','attended',{ago(5)},{ago(2,'13:55')},'manual');")

rx = {
    "m1": ["ex1", "ex4", "ex6"],
    "m2": ["ex8", "ex6", "ex10"],
    "m3": ["ex1", "ex6", "ex8"],
    "m4": ["ex1", "ex4", "ex8"],
    "m5": ["ex2", "ex4", "ex6"],
}
for mid, items in rx.items():
    add_prescription("p_" + mid, mid, "第1回の復習メニュー", "event_broadcast", items, 7, event="e0")

# ---------- 実施記録・フィード・応援 ----------
done_days = {"m1": [6, 5, 4, 3, 2, 1], "m2": [6, 4, 2, 1], "m3": [5, 4, 3, 2, 1], "m4": [3], "m5": [6, 5, 4, 3, 2, 1]}
pains = {"m1": [5, 5, 4, 4, 3, 3], "m2": [4, 4, 5, 5], "m3": [1, 1, 0, 0, 0], "m4": [2], "m5": [0] * 6}
nick = {m[0]: m[4] for m in members}
log_i = 0
for mid, days in done_days.items():
    streak = 0
    prev = None
    for k, d in enumerate(sorted(days, reverse=True)):
        streak = streak + 1 if prev is not None and prev - d == 1 else 1
        prev = d
        log_i += 1
        lid = f"lg{log_i}"
        item_ids = [f"p_{mid}_{i}" for i in range(len(rx[mid]))]
        pain = pains[mid][k]
        out.append(f"INSERT INTO exercise_logs VALUES ({q(lid)},{q(mid)},{q('p_' + mid)},{jst_date(d)},{q(item_ids)},1,{pain},NULL,{ago(d,'19:00')});")
        first = ex_by_id[rx[mid][0]][1]
        msg = f"「{first}」ほか{len(rx[mid])}種目の自主トレを完了しました"
        out.append(f"INSERT INTO feed_posts VALUES ({q('fp' + str(log_i))},{q(mid)},{q(lid)},{q(msg)},{streak},{ago(d,'19:00')});")

cheer_pairs = [("fp1", "m3", "clap"), ("fp1", "m5", "flower"), ("fp2", "m5", "clap"), ("fp6", "m2", "fire"), ("fp6", "m3", "clap"), ("fp6", "m5", "muscle"),
               ("fp10", "m1", "clap"), ("fp12", "m1", "flower"), ("fp15", "m1", "clap"), ("fp15", "m2", "fire"), ("fp20", "m1", "muscle")]
for i, (pid, frm, stamp) in enumerate(cheer_pairs):
    out.append(f"INSERT INTO cheers VALUES ('ch{i+1}',{q(pid)},{q(frm)},{q(stamp)},NULL,{ago(1,'20:00')});")

# ---------- カルテ ----------
kartes = [
    ("k1", "m1", "e_p1", 2,
     "右膝の痛みは前回より少し楽。階段の下りでまだ痛む。NRSは3。膝の屈曲は右120度、左135度。大腿四頭筋のMMTは右4、左5。歩行時に右膝のわずかな内反あり。深いスクワットと正座は禁止。椅子での膝伸ばしを継続し、かかと上げを追加。",
     {"s": "右膝痛は前回より軽減。階段降段時に疼痛残存（NRS 3）。", "o": "膝屈曲ROM 右120°/左135°。大腿四頭筋MMT 右4/左5。歩行時右膝軽度内反。", "a": "右変形性膝関節症。疼痛は改善傾向だが大腿四頭筋筋力低下が残存。", "p": "椅子での膝伸ばしを継続、支持ありのかかと上げを追加。深屈曲動作は回避。"},
     [{"item": "膝屈曲ROM", "value": "120°", "side": "右"}, {"item": "膝屈曲ROM", "value": "135°", "side": "左"}, {"item": "大腿四頭筋MMT", "value": "4", "side": "右"}, {"item": "疼痛NRS", "value": "3", "side": None}],
     [{"name": "スクワット（深め）", "exerciseId": "ex3", "reason": "膝深屈曲で疼痛増悪の恐れ"}, {"name": "正座", "exerciseId": None, "reason": "膝深屈曲"}]),
    ("k2", "m2", "e0", 7,
     "腰の痛みはNRS4。10分歩くと足がしびれる。円背が目立つ。前屈やひねりは避けたい。骨盤の前後傾と胸を開くストレッチを指導。",
     {"s": "腰痛NRS4。10分程度の歩行で下肢しびれ出現。", "o": "胸椎後弯増強（円背）。体幹屈曲で症状誘発なし、伸展で軽度しびれ。", "a": "腰部脊柱管狭窄症＋円背。骨粗鬆症既往のため体幹の強い屈曲・回旋は回避。", "p": "座位での骨盤前後傾、胸を開くストレッチ、あご引き運動を処方。"},
     [{"item": "疼痛NRS", "value": "4", "side": None}],
     [{"name": "体幹ひねり運動", "exerciseId": "ex7", "reason": "骨粗鬆症・腰痛のため回旋負荷を回避"}, {"name": "立って前屈ストレッチ", "exerciseId": "ex9", "reason": "体幹屈曲負荷"}]),
]
for kid, mid, ev, d, tr, soap, meas, contra in kartes:
    out.append(f"INSERT INTO karte_records VALUES ({q(kid)},{q(mid)},'t1',{q(ev)},{q(tr)},NULL,{q(soap['s'])},{q(soap['o'])},{q(soap['a'])},{q(soap['p'])},{q(meas)},{q(contra)},1,{ago(d,'15:00')},{ago(d,'15:00')});")

print("\n".join(out))
