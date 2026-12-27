from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("csat_v2", "0008_organizationcreation")]
    operations = [
        migrations.CreateModel(
            name="StudioRecord",
            fields=[
                ("key", models.CharField(max_length=190, primary_key=True, serialize=False)),
                ("data", models.JSONField(default=dict)),
                ("updated", models.DateTimeField(auto_now=True)),
            ],
        )
    ]
