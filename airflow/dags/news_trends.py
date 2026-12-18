from datetime import timedelta

import pendulum
from airflow.providers.standard.operators.bash import BashOperator
from airflow.sdk import DAG

COMMAND = '''docker exec "${BRIEFING_API_CONTAINER:-dev-trend-briefing-api-1}" python -m app.news_analysis'''


with DAG(
    dag_id="weekly_news_trends",
    start_date=pendulum.datetime(2026, 11, 23, tz="Asia/Seoul"),
    schedule="0 9 * * 1",
    catchup=False,
    max_active_runs=1,
    default_args={"retries": 1, "retry_delay": timedelta(minutes=5)},
):
    # Use the run's Seoul date so retries and historical runs keep the same comparison week.
    scheduled_date = {"RUN_DATE": "{{ dag_run.run_after.in_timezone('Asia/Seoul').to_date_string() }}"}
    collect = BashOperator(
        task_id="collect_news",
        bash_command=COMMAND + ' collect --as-of "$RUN_DATE"',
        env=scheduled_date,
        append_env=True,
        do_xcom_push=False,
    )
    analyze = BashOperator(
        task_id="save_pandas_report",
        bash_command=COMMAND + ' analyze --as-of "$RUN_DATE"',
        env=scheduled_date,
        append_env=True,
        do_xcom_push=False,
    )
    collect >> analyze
