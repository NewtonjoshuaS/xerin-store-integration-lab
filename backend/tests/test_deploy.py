"""Deployment configuration: DATABASE_URL parsing, production media serving, safe re-seeding."""
import pytest
from django.core.management import call_command

from apps.catalog.models import Product
from config.settings import parse_database_url


def test_supabase_pooler_url_keeps_sslmode_and_decodes_password():
    db = parse_database_url("postgresql://postgres.abcd:p%40ss%23word@aws-0-eu-central-1.pooler.supabase.com:5432/"
                            "postgres?sslmode=require")
    assert db["HOST"] == "aws-0-eu-central-1.pooler.supabase.com" and db["PORT"] == 5432
    assert db["USER"] == "postgres.abcd" and db["PASSWORD"] == "p@ss#word" and db["NAME"] == "postgres"
    assert db["OPTIONS"] == {"sslmode": "require"}


def test_plain_postgres_url_has_no_options():
    db = parse_database_url("postgres://xerin:secret@db:5432/xerin_store")
    assert db["OPTIONS"] == {} and db["PASSWORD"] == "secret" and db["NAME"] == "xerin_store"


@pytest.mark.django_db
def test_seed_does_not_overwrite_admin_edits():
    call_command("seed_store")
    p = Product.objects.first()
    p.price, p.quantity = 1, 3
    p.save()
    call_command("seed_store")  # runs on every Render deploy
    p.refresh_from_db()
    assert p.price == 1 and p.quantity == 3


@pytest.mark.django_db
def test_media_served_without_debug(client, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    (tmp_path / "hello.txt").write_text("hi")
    r = client.get("/media/hello.txt")
    assert r.status_code == 200 and b"".join(r.streaming_content) == b"hi"
