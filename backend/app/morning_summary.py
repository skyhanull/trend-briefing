import json
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

from psycopg.types.json import Jsonb

from .database import connect


def main():
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    with connect() as connection:
        if sys.argv[1:] == ["read"]:
            rows = connection.execute(
                "SELECT user_id, topics FROM daily_briefings WHERE briefing_date = %s",
                (today,),
            ).fetchall()
            print(json.dumps(rows, ensure_ascii=False))
        elif sys.argv[1:] == ["save"]:
            for row in json.load(sys.stdin):
                connection.execute(
                    """
                    UPDATE daily_briefings SET topics = %s
                    WHERE user_id = %s AND briefing_date = %s AND topics = %s
                    """,
                    (Jsonb(row["topics"]), row["user_id"], today, Jsonb(row["previous"])),
                )
        else:
            raise SystemExit("Expected read or save")


if __name__ == "__main__":
    main()
