"""シードSQLを生成するスクリプト。

実開催セミナー「美尻・美姿勢 いきいき体操」の参加者・評価結果と
マスタデータ（セラピスト・リスクタグ定義・エクササイズ）を生成する。
実行: python3 seed/generate.py > seed/seed.sql
"""
import json
import sys

REPLACE_MODE = "--replace" in sys.argv
INS = "INSERT OR IGNORE" if REPLACE_MODE else "INSERT"

PW = "pbkdf2$100000$E+GCd3XQKXGthczoei3n4Q==$2s0mBB4XSVn2ATrNQEFL0GpJEPgX9HQlSyhoeIBDT60="
PW_YUKO = "pbkdf2$100000$KOTzuWg+xVkGrQCC0XMztg==$Y7s8Adgp4uSFDPTSz0kGZkuZ2xaFOVTGe4mL6cFoBT8="
NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')"


def q(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (list, dict)):
        v = json.dumps(v, ensure_ascii=False)
    return "'" + str(v).replace("'", "''") + "'"


out = ["-- 自動生成: python3 seed/generate.py > seed/seed.sql", "PRAGMA foreign_keys = ON;"]
if REPLACE_MODE:
    out.extend([
        "-- 既存のダミーイベント・顧客関連データを削除（セラピスト・マスタは保持）",
        "DELETE FROM event_chat_messages;",
        "DELETE FROM cheers;",
        "DELETE FROM feed_posts;",
        "DELETE FROM exercise_logs;",
        "DELETE FROM periodic_evaluations;",
        "DELETE FROM daily_condition_logs;",
        "DELETE FROM karte_records;",
        "DELETE FROM posture_reports;",
        "DELETE FROM posture_assessments;",
        "DELETE FROM event_participants;",
        "DELETE FROM events;",
        "DELETE FROM prescription_items;",
        "DELETE FROM prescriptions;",
        "DELETE FROM member_risk_tags;",
        "DELETE FROM intake_forms;",
        "DELETE FROM member_devices;",
        "DELETE FROM member_profiles;",
        "DELETE FROM users WHERE role = 'member';",
    ])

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
    out.append(f"{INS} INTO risk_tag_definitions VALUES ({q(code)},{q(label)},{q(icon)},{q(color)},{q(avoid)},{q(alt)},{i});")

# ---------- セラピスト（大塚 和宏・内藤 裕子） ----------
out.append(
    f"{INS} INTO users (id,role,login_id,password_hash,name,name_kana,nickname,font_scale,created_at,updated_at) VALUES "
    f"('t1','therapist','kotsuka@creativesd.net',{q(PW)},'大塚 和宏','オオツカ カズヒロ','かずひろ','normal',{NOW},{NOW});"
)
out.append(
    f"{INS} INTO users (id,role,login_id,password_hash,name,name_kana,nickname,font_scale,created_at,updated_at) VALUES "
    f"('t2','therapist','masao0822yuko0616@gmail.com',{q(PW_YUKO)},'内藤 裕子','ナイトウ ユウコ','ゆうこ','normal',{NOW},{NOW});"
)

# ---------- 実参加者（「美尻・美姿勢 いきいき体操」24名） ----------
members = [
    ("m1", "WL-0001", "西山", "ニシヤマ", "inv-wl-0001"),
    ("m2", "WL-0002", "ますみ", "マスミ", "inv-wl-0002"),
    ("m3", "WL-0003", "米田", "ヨネダ", "inv-wl-0003"),
    ("m4", "WL-0004", "たねこ", "タネコ", "inv-wl-0004"),
    ("m5", "WL-0005", "升田", "マスダ", "inv-wl-0005"),
    ("m6", "WL-0006", "藤本", "フジモト", "inv-wl-0006"),
    ("m7", "WL-0007", "あまら", "アマラ", "inv-wl-0007"),
    ("m8", "WL-0008", "好美", "ヨシミ", "inv-wl-0008"),
    ("m9", "WL-0009", "東 和子", "ヒガシ カズコ", "inv-wl-0009"),
    ("m10", "WL-0010", "大塚 枡子", "オオツカ マスコ", "inv-wl-0010"),
    ("m11", "WL-0011", "宏男", "ヒロオ", "inv-wl-0011"),
    ("m12", "WL-0012", "東原", "ヒガシハラ", "inv-wl-0012"),
    ("m13", "WL-0013", "上田", "ウエダ", "inv-wl-0013"),
    ("m14", "WL-0014", "朱美", "アケミ", "inv-wl-0014"),
    ("m15", "WL-0015", "伊都子", "イツコ", "inv-wl-0015"),
    ("m16", "WL-0016", "山口", "ヤマグチ", "inv-wl-0016"),
    ("m17", "WL-0017", "渡部", "ワタナベ", "inv-wl-0017"),
    ("m18", "WL-0018", "増永", "マスナガ", "inv-wl-0018"),
    ("m19", "WL-0019", "恵", None, "inv-wl-0019"),
    ("m20", "WL-0020", "黒田 辻子", "クロダ ツジコ", "inv-wl-0020"),
    ("m21", "WL-0021", "城戸 千登勢", "キド チトセ", "inv-wl-0021"),
    ("m22", "WL-0022", "客井 恒子", None, "inv-wl-0022"),
    ("m23", "WL-0023", "久重 房子", "ヒサシゲ フサコ", "inv-wl-0023"),
    ("m24", "WL-0024", "二宮 洋子", "ニノミヤ ヨウコ", "inv-wl-0024"),
]
for mid, code, name, kana, inv in members:
    out.append(
        f"INSERT INTO users (id,role,member_code,invite_code,invite_expires_at,name,name_kana,nickname,birth_date,font_scale,created_at,updated_at) VALUES "
        f"({q(mid)},'member',{q(code)},{q(inv)},'2099-12-31T00:00:00.000Z',{q(name)},{q(kana)},{q(name)},NULL,'large',{NOW},{NOW});")
    out.append(f"INSERT INTO member_profiles (user_id,therapist_id,gender,phone,notes) VALUES ({q(mid)},'t1',NULL,NULL,NULL);")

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
    out.append(f"{INS} INTO exercises VALUES ({q(eid)},{q(name)},{q(desc)},{q(steps)},{q(caut)},NULL,{q(yt(name))},{q(posture)},{q(contra)},{q(alt)},{q(reps)},{q(sets)},{q(hold)});")

# ---------- イベント（美尻・美姿勢 いきいき体操 4回分） ----------
events = [
    ("e_20261119", "美尻・美姿勢 いきいき体操（11/19）", "運動機能チェック（開眼片足立ち・椅子立ち上がり）", "2026-11-19T01:00:00.000Z", "2026-11-19T02:30:00.000Z", "ikiiki-token-20261119"),
    ("e_20261127", "美尻・美姿勢 いきいき体操（11/27）", "運動機能チェック（75〜79歳枠：開眼片足立ち・椅子立ち上がり・指輪っかテスト）", "2026-11-27T01:00:00.000Z", "2026-11-27T02:30:00.000Z", "ikiiki-token-20261127"),
    ("e_20261128", "美尻・美姿勢 いきいき体操（11/28）", "運動機能チェック（開眼片足立ち・椅子立ち上がり・指輪っかテスト）", "2026-11-28T01:00:00.000Z", "2026-11-28T02:30:00.000Z", "ikiiki-token-20261128"),
    ("e_20261216", "美尻・美姿勢 いきいき体操（12/16）", "運動機能チェック（開眼片足立ち・椅子立ち上がり・指輪っかテスト）", "2026-12-16T01:00:00.000Z", "2026-12-16T02:30:00.000Z", "ikiiki-token-20261216"),
]
for eid, title, desc, start_at, end_at, token in events:
    out.append(
        f"INSERT INTO events VALUES ({q(eid)},'t1','group',{q(title)},{q(desc)},NULL,{q(start_at)},{q(end_at)},20,'completed',{q(token)},NULL,{q(start_at)},{q(end_at)});"
    )

# ---------- 参加記録 & 定期評価（体力測定） ----------
evaluations = [
    # 11/19 (木)
    ("e_20261119", "2026-11-19", "m1", 4, 30, None),
    ("e_20261119", "2026-11-19", "m2", 60, 18, None),
    ("e_20261119", "2026-11-19", "m3", 2, 19, None),
    ("e_20261119", "2026-11-19", "m4", None, 19, None),
    ("e_20261119", "2026-11-19", "m5", 25, 20, None),
    ("e_20261119", "2026-11-19", "m6", 40, 22, None),
    # 11/27 (金)
    ("e_20261127", "2026-11-27", "m7", 5, 18, "Y"),
    ("e_20261127", "2026-11-27", "m8", 5, 17, "Y"),
    ("e_20261127", "2026-11-27", "m9", 5, 20, "Y"),
    ("e_20261127", "2026-11-27", "m10", 8, 15, "Y"),
    ("e_20261127", "2026-11-27", "m11", 9, 18, "N"),
    ("e_20261127", "2026-11-27", "m12", 15, 13, "Y"),
    ("e_20261127", "2026-11-27", "m13", 60, 13, "N"),
    # 11/28 (土)
    ("e_20261128", "2026-11-28", "m14", 120, 29, "N"),
    ("e_20261128", "2026-11-28", "m15", 40, 20, "Y"),
    ("e_20261128", "2026-11-28", "m16", 120, 28, "Y"),
    ("e_20261128", "2026-11-28", "m17", 6, 16, "N"),
    ("e_20261128", "2026-11-28", "m18", 110, 25, "N"),
    ("e_20261128", "2026-11-28", "m19", 118, 26, "N"),
    # 12/16 (水)
    ("e_20261216", "2026-12-16", "m20", 20, 20, "N"),
    ("e_20261216", "2026-12-16", "m21", 4, 18, "Y"),
    ("e_20261216", "2026-12-16", "m22", 1, 20, "N"),
    ("e_20261216", "2026-12-16", "m23", 2, 0, "Y"),
    ("e_20261216", "2026-12-16", "m9", 10, 30, "Y"),
    ("e_20261216", "2026-12-16", "m24", 1.12, 32, "Y"),
    ("e_20261216", "2026-12-16", "m10", 10, 14, "Y"),
]

for idx, (eid, eval_date, mid, one_leg, cs30, ring) in enumerate(evaluations, start=1):
    ts = f"{eval_date}T01:00:00.000Z"
    out.append(
        f"INSERT INTO event_participants VALUES ({q(eid)},{q(mid)},'attended',{q(ts)},{q(ts)},'manual');"
    )
    out.append(
        f"INSERT INTO periodic_evaluations (id,member_id,therapist_id,eval_date,cs30,grip_r,grip_l,one_leg_r,one_leg_l,tug,ring_test,advice,next_goal,created_at) VALUES "
        f"({q('pe_' + str(idx))},{q(mid)},'t1',{q(eval_date)},{q(cs30)},NULL,NULL,{q(one_leg)},NULL,NULL,{q(ring)},NULL,NULL,{q(ts)});"
    )

print("\n".join(out))
