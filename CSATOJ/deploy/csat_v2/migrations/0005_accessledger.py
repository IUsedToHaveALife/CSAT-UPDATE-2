from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('csat_v2', '0004_firstverdict')]
    operations = [migrations.CreateModel(name='AccessLedger', fields=[
        ('id', models.AutoField(primary_key=True, serialize=False, auto_created=True, verbose_name='ID')),
        ('profiles', models.JSONField(default=list)),
        ('organizations', models.JSONField(default=list)),
        ('owned', models.JSONField(default=list)),
        ('grants', models.JSONField(default=dict)),
        ('revision', models.PositiveBigIntegerField(default=0)),
        ('heartbeat', models.DateTimeField(null=True)),
        ('history', models.JSONField(default=list)),
    ])]
