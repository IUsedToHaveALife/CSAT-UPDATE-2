from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('csat_v2', '0006_contestcopy')]
    operations = [migrations.CreateModel(name='LessonCreation', fields=[
        ('request_id', models.UUIDField(primary_key=True, serialize=False)),
        ('fingerprint', models.CharField(max_length=64)),
        ('contest', models.OneToOneField(to='judge.contest', on_delete=models.CASCADE)),
        ('creator', models.ForeignKey(to='judge.profile', null=True, on_delete=models.SET_NULL)),
        ('template', models.CharField(max_length=160, blank=True)),
        ('category', models.CharField(max_length=20)),
        ('owner', models.UUIDField()),
    ])]
